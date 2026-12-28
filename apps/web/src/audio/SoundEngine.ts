import type { GamePhase, CrashEnvironment } from "@flight404/game-types";
import { useGameStore } from "../stores/useGameStore";
import line from "./captain.wav";
import { distantStrike, strikes, contact, callout, random, clamp } from "../scenes/timeline";

// Original sound design. One reusable context and noise bed. Gain automation runs on
// the audio thread, independent of canvas frames and of the room's outcome logic.
type Layer = { source: AudioScheduledSourceNode; gain: GainNode };
class SoundEngine {
  private ctx?: AudioContext;
  private fx?: GainNode;
  private ambient?: GainNode;
  private noise?: AudioBuffer;
  private reverb?: ConvolverNode;
  private bed?: GainNode;
  private background?: GainNode;
  private captain?: AudioBuffer;
  private rate = 1;
  private layers: Layer[] = [];
  private timers: number[] = [];
  private phase: GamePhase | null = null;
  private started = 0;
  private env: CrashEnvironment = "ocean";
  private survived: boolean | null = null;

  unlock() {
    try {
      if (!this.ctx) {
        const c = (this.ctx = new AudioContext());
        const limiter = c.createDynamicsCompressor();
        limiter.threshold.value = -11;
        limiter.ratio.value = 8;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.19;
        void fetch(line)
          .then((r) => r.arrayBuffer())
          .then((data) => c.decodeAudioData(data))
          .then((data) => {
            this.captain = data;
          })
          .catch(() => {
            /* Keep the native speech fallback. */
          });
        limiter.connect(c.destination);
        this.fx = c.createGain();
        this.ambient = c.createGain();
        this.fx.connect(limiter);
        this.ambient.connect(limiter);
        this.bed = c.createGain();
        this.background = c.createGain();
        this.bed.connect(this.fx);
        this.background.connect(this.ambient);
        this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
        const samples = this.noise.getChannelData(0),
          rng = random(331);
        for (let i = 0; i < samples.length; i++) samples[i] = rng() * 2 - 1;
        // Short, decorrelated stereo impulse with sparse wall reflections.
        const impulse = c.createBuffer(2, Math.round(c.sampleRate * 0.88), c.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const channel = impulse.getChannelData(ch);
          for (let i = 0; i < channel.length; i++) {
            const t = i / c.sampleRate;
            if (t > 0.024) channel[i] = (rng() * 2 - 1) * Math.exp(-6.4 * t);
          }
        }
        this.reverb = c.createConvolver();
        this.reverb.buffer = impulse;
        const wet = c.createGain();
        wet.gain.value = 0.31;
        this.reverb.connect(wet).connect(this.bed);
        this.volume();
        useGameStore.subscribe((s, prev) => {
          if (s.audio !== prev.audio) this.volume();
        });
        if (this.phase) this.syncWithPhase(this.phase, this.survived, this.started, this.env, true);
      }
      void this.ctx.resume().catch(() => undefined);
    } catch {
      /* Web Audio is optional. Captions and visual timing remain available. */
    }
  }
  private volume() {
    const a = useGameStore.getState().audio;
    const master = a.muted ? 0 : a.masterVolume * (a.reducedIntensity ? 0.44 : 1);
    this.fx!.gain.setTargetAtTime(master * a.sfxVolume, this.ctx!.currentTime, 0.026);
    this.ambient!.gain.setTargetAtTime(master * a.musicVolume, this.ctx!.currentTime, 0.056);
    if (!master || !a.sfxVolume) window.speechSynthesis?.cancel();
  }
  private stop() {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
    window.speechSynthesis?.cancel();
    useGameStore.getState().setCaptionText(null);
    if (this.ctx) {
      const now = this.ctx.currentTime;
      for (const bus of [this.bed!, this.background!]) {
        bus.gain.cancelScheduledValues(now);
        bus.gain.setTargetAtTime(1, now, 0.055);
      }
      for (const { source, gain } of this.layers) {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0, now, 0.055);
        source.stop(now + 0.31);
      }
    }
    this.layers = [];
  }
  // Each cue is relative to phaseStartedAt. Rejoins start partway through sustained
  // sounds and skip expired transients, including speech.
  private cue(
    at: number,
    seconds: number,
    kind: "wind" | "band" | "tone",
    hz: number,
    to: number,
    level: number,
    attack: number,
    release: number,
    pan = 0,
    ambient = false,
    offset?: number,
  ) {
    if (!this.ctx) return;
    const age = offset ?? this.age();
    if (age >= at + seconds) return;
    const c = this.ctx,
      start = c.currentTime + Math.max(0, at - age) / this.rate,
      progress = Math.max(0, age - at),
      end = start + (seconds - progress) / this.rate;
    const gain = c.createGain(),
      stereo = c.createStereoPanner();
    stereo.pan.value = pan;
    gain.connect(stereo);
    stereo.connect(ambient ? this.background! : this.bed!);
    if (this.reverb && this.phase === "MAYDAY" && !ambient && at >= strikes[0] && kind !== "tone")
      stereo.connect(this.reverb);
    const left = end - start;
    const fade = Math.min(release / this.rate, left * 0.88);
    const up = Math.min(left - fade, Math.max(0.002, (attack - progress) / this.rate));
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level * clamp((left * this.rate) / release), start + up);
    gain.gain.setValueAtTime(level * clamp((left * this.rate) / release), end - fade);
    gain.gain.exponentialRampToValueAtTime(0.0003, end);
    gain.gain.linearRampToValueAtTime(0, end + 0.012);
    let source: AudioScheduledSourceNode, param: AudioParam;
    if (kind === "tone") {
      const osc = c.createOscillator();
      param = osc.frequency;
      osc.connect(gain);
      source = osc;
    } else {
      const noise = c.createBufferSource(),
        filter = c.createBiquadFilter();
      noise.buffer = this.noise!;
      noise.loop = true;
      filter.type = kind === "wind" ? "lowpass" : "bandpass";
      filter.Q.value = kind === "wind" ? 0.25 : 3.6;
      param = filter.frequency;
      noise.connect(filter);
      filter.connect(gain);
      source = noise;
    }
    param.setValueAtTime(hz + ((to - hz) * progress) / seconds, start);
    param.linearRampToValueAtTime(to, end);
    const layer = { source, gain };
    this.layers.push(layer);
    source.onended = () => {
      const index = this.layers.indexOf(layer);
      if (index !== -1) this.layers.splice(index, 1);
      source.disconnect();
      gain.disconnect();
      stereo.disconnect();
    };
    if (source instanceof AudioBufferSourceNode)
      source.start(start, (progress + Math.abs(pan) * 1.3 + at) % 4);
    else source.start(start);
    source.stop(end + 0.02);
  }
  private age() {
    return ((Date.now() - this.started) * this.rate) / 1000;
  }
  private captainLine() {
    const c = this.ctx,
      buffer = this.captain;
    if (!c || !buffer) return false;
    const age = this.age();
    if (age >= callout + buffer.duration) return true;
    const source = c.createBufferSource(),
      gain = c.createGain();
    source.buffer = buffer;
    source.playbackRate.value = this.rate;
    const high = c.createBiquadFilter(),
      low = c.createBiquadFilter(),
      presence = c.createBiquadFilter();
    high.type = "highpass";
    high.frequency.value = 220 * this.rate;
    low.type = "lowpass";
    low.frequency.value = 3900 * this.rate;
    presence.type = "peaking";
    presence.frequency.value = 1850 * this.rate;
    presence.gain.value = 3.4;
    gain.gain.value = 1.32;
    source.connect(high).connect(low).connect(presence).connect(gain).connect(this.fx!);
    const layer = { source, gain };
    this.layers.push(layer);
    source.onended = () => {
      this.layers = this.layers.filter((l) => l !== layer);
      for (const n of [source, high, low, presence, gain]) n.disconnect();
    };
    source.start(c.currentTime + Math.max(0, callout - age) / this.rate, Math.max(0, age - callout));
    return true;
  }
  private strike(at: number, second: boolean) {
    const pan = second ? -0.46 : 0.36;
    // Split the pressure front, electrical snap and body resonance. Distinct
    // noise offsets and spaced low-pass reflections create the rolling tail.
    this.cue(at, 0.105, "wind", second ? 11500 : 8200, 1800, 0.76, 0.002, 0.092, pan);
    this.cue(at + 0.022, 0.22, "band", second ? 3600 : 4700, 520, 0.74, 0.005, 0.196, -pan);
    this.cue(at + 0.012, 1.3, "wind", second ? 810 : 580, 59, second ? 2.18 : 1.8, 0.017, 1.21, pan * 0.43);
    this.cue(at + 0.016, 0.65, "tone", second ? 71 : 88, 31, 0.169, 0.02, 0.59);
    this.cue(at + 0.09, 1.86, "wind", second ? 139 : 197, 42, 1.42, 0.16, 1.32, -pan);
    for (let i = 0; i < (second ? 6 : 4); i++) {
      const echo = at + 0.08 + i * (second ? 0.139 : 0.096);
      this.cue(
        echo,
        0.62 + i * 0.13,
        "wind",
        1390 / (1 + i),
        93,
        0.63 / (1 + 0.28 * i),
        0.028,
        0.52 + i * 0.1,
        (i % 2 ? -1 : 1) * 0.69,
      );
      this.cue(
        at + 0.038 + i * 0.054,
        0.096,
        "band",
        810 + 179 * i,
        290,
        0.28,
        0.004,
        0.085,
        i % 2 ? 0.56 : -0.56,
      );
    }
  }
  private duck(from: number, to: number, level: number) {
    if (!this.ctx) return;
    const age = this.age(),
      now = this.ctx.currentTime;
    if (age >= to) return;
    for (const bus of [this.bed!, this.background!]) {
      const time = now + Math.max(0, from - age) / this.rate;
      bus.gain.setTargetAtTime(level, time, 0.044);
      bus.gain.setTargetAtTime(1, now + (to - age) / this.rate, 0.073);
    }
  }
  private announce(at: number, text: string, boarding = false) {
    const delay = ((at - this.age()) * 1000) / this.rate;
    const recorded = !boarding && this.captainLine();
    if (delay < -480) return;
    this.timers.push(
      window.setTimeout(
        () => {
          const store = useGameStore.getState(),
            a = store.audio;
          if (store.accessibility.captionsEnabled) {
            store.setCaptionText(text);
            this.timers.push(
              window.setTimeout(
                () => useGameStore.getState().setCaptionText(null),
                (boarding ? 4900 : 1820) / this.rate,
              ),
            );
          }
          if (recorded || !this.ctx || a.muted || !window.speechSynthesis) return;
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = "en-US";
          utter.pitch = 0.91;
          utter.rate = boarding ? 0.93 : 1.09;
          utter.volume =
            a.masterVolume * a.sfxVolume * (a.reducedIntensity ? 0.52 : 1) * (boarding ? 0.52 : 1);
          window.speechSynthesis.speak(utter);
        },
        Math.max(0, delay),
      ),
    );
  }
  playSwapRequest() {
    this.cue(0, 0.29, "tone", 523, 554, 0.075, 0.02, 0.22, 0, false, 0);
    this.cue(0.12, 0.36, "tone", 784, 784, 0.065, 0.018, 0.29, 0, false, 0);
  }
  playSwapConfirm() {
    this.cue(0, 0.18, "tone", 598, 680, 0.13, 0.008, 0.15, 0, false, 0);
    this.cue(0.1, 0.21, "tone", 780, 820, 0.09, 0.013, 0.18, 0, false, 0);
  }
  syncWithPhase(
    phase: GamePhase | null,
    survived: boolean | null = null,
    started = Date.now(),
    environment: CrashEnvironment = "ocean",
    force = false,
    rate = 1,
  ) {
    if (!force && phase === this.phase && phase && Math.abs(this.started - started) < 220) return;
    this.stop();
    this.rate = rate;
    this.phase = phase;
    this.started = started;
    this.env = environment;
    this.survived = survived;
    if (!phase) return;
    if (phase === "TAKEOFF" || phase === "IN_FLIGHT" || phase === "MAYDAY" || phase === "CRASH") {
      this.cue(0, phase === "CRASH" ? contact + 0.4 : 80, "band", 173, 148, 0.27, 0.12, 0.49, 0.12, true);
      this.cue(0, phase === "CRASH" ? contact + 0.2 : 80, "wind", 346, 431, 0.26, 0.13, 0.54, -0.24, true);
    }
    if (phase === "LOBBY") {
      this.cue(0, 3600, "wind", 960, 780, 0.19, 1, 1, 0, true);
      for (let i = 0; i < 5; i++)
        this.cue(i * 0.23, 3600, "band", 230 + i * 107, 348 + i * 76, 0.13, 0.48, 1, i * 0.36 - 0.72, true);
      this.announce(2.2, "Flight four oh four is now boarding. Please proceed to the gate.", true);
    } else if (phase === "SEAT_EXCHANGE" || phase === "SEATS_LOCKED") {
      this.cue(0, 60, "wind", 370, 355, 0.27, 0.44, 1, 0, true);
    } else if (phase === "TAKEOFF") {
      this.cue(0, 0.92, "tone", 902, 902, 0.083, 0.01, 0.82);
      this.announce(0.61, "Cabin crew, prepare for departure.", true);
      this.cue(0, 10.6, "tone", 41, 117, 0.107, 3, 0.72);
      this.cue(1.43, 8.7, "band", 192, 1660, 0.29, 2.4, 0.58, 0.22);
      this.cue(0, 10.3, "wind", 210, 1960, 0.56, 4.5, 1, -0.11);
      this.cue(2.15, 4.69, "wind", 68, 143, 1.14, 2.64, 0.64);
    } else if (phase === "IN_FLIGHT") {
      this.cue(0, 72, "tone", 77, 78, 0.052, 0.32, 1);
      this.cue(0, 72, "wind", 424, 506, 0.46, 0.24, 2, 0, true);
      this.cue(0, 72, "band", 914, 710, 0.113, 0.61, 2, -0.17);
    } else if (phase === "MAYDAY") {
      this.cue(0, 4.7, "wind", 360, 2650, 0.49, 2.3, 0.29);
      this.cue(0, 4.55, "tone", 78, 53, 0.117, 1, 0.42);
      strikes.forEach((at, i) => this.strike(at, !!i));
      this.duck(callout - 0.07, strikes[1] - 0.14, 0.24);
      this.cue(callout - 0.042, 0.089, "band", 3800, 1810, 0.13, 0.006, 0.06);
      this.cue(callout, 1.66, "band", 2150, 1650, 0.068, 0.032, 0.089);
      this.announce(callout, "MAYDAY! MAYDAY! MAYDAY!");
    } else if (phase === "CRASH") {
      this.cue(0, 1.51, "wind", 201, 71, 1.58, 0.059, 1.3, -0.43);
      this.cue(distantStrike + 0.49, 1.84, "wind", 343, 73, 2.1, 0.23, 1.43, 0.62);
      this.cue(distantStrike + 0.82, 1.52, "band", 126, 49, 1.36, 0.16, 1.17, -0.44);
      this.cue(0, contact + 0.08, "wind", 1300, 2700, 0.43, 3.9, 0.15, 0.18);
      this.cue(0, contact, "tone", 61, 102, 0.119, 2, 0.18);
      this.cue(contact, 1.1, "tone", 102, 28, 0.29, 0.012, 0.87);
      this.cue(contact, 1.62, "wind", 469, 58, 1.75, 0.02, 1.41);
      if (environment === "ocean") {
        this.duck(contact + 0.26, contact + 0.64, 0.52);
        this.cue(contact + 0.022, 1.94, "wind", 3300, 212, 0.76, 0.094, 1.32, 0.42);
        this.cue(contact + 0.09, 1.66, "wind", 920, 88, 1.15, 0.16, 1.24, -0.41);
        for (let i = 0; i < 3; i++) {
          this.cue(
            contact + 0.41 + i * 0.41,
            0.87,
            "band",
            2010 - i * 434,
            197,
            0.48,
            0.19,
            0.62,
            i % 2 ? 0.67 : -0.49,
          );
          this.cue(
            contact + 0.51 + i * 0.38,
            0.81,
            "wind",
            629,
            143,
            0.56,
            0.13,
            0.54,
            i % 2 ? -0.45 : 0.59,
            true,
          );
        }
        this.cue(contact + 0.09, 1.38, "band", 3571, 931, 0.49, 0.19, 1, -0.25);
        this.cue(contact + 0.57, 1.12, "wind", 236, 86, 0.78, 0.22, 0.84, 0.31, true);
      }
    } else if (phase === "RESULTS" && survived !== null) {
      this.cue(0.03, 0.68, "tone", survived ? 522 : 218, survived ? 530 : 131, 0.13, 0.04, 0.58);
    }
  }
}
export const soundEngine = new SoundEngine();
