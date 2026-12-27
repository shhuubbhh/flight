import type { GamePhase, CrashEnvironment } from "@flight404/game-types";
import { useGameStore } from "../stores/useGameStore";
import { strikes, contact, callout, random, clamp } from "../scenes/timeline";

// Original sound design. One reusable context and noise bed. Gain automation runs on
// the audio thread, independent of canvas frames and of the room's outcome logic.
type Layer = { source: AudioScheduledSourceNode; gain: GainNode };
class SoundEngine {
  private ctx?: AudioContext;
  private fx?: GainNode;
  private ambient?: GainNode;
  private noise?: AudioBuffer;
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
        limiter.ratio.value = 5;
        limiter.connect(c.destination);
        this.fx = c.createGain();
        this.ambient = c.createGain();
        this.fx.connect(limiter);
        this.ambient.connect(limiter);
        this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
        const samples = this.noise.getChannelData(0),
          rng = random(331);
        for (let i = 0; i < samples.length; i++) samples[i] = rng() * 2 - 1;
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
    const age = offset ?? (Date.now() - this.started) / 1000;
    if (age >= at + seconds) return;
    const c = this.ctx,
      start = c.currentTime + Math.max(0, at - age),
      progress = Math.max(0, age - at),
      end = start + seconds - progress;
    const gain = c.createGain(),
      stereo = c.createStereoPanner();
    stereo.pan.value = pan;
    gain.connect(stereo);
    stereo.connect(ambient ? this.ambient! : this.fx!);
    const left = end - start;
    const fade = Math.min(release, left * 0.68);
    const up = Math.min(left - fade, Math.max(0.007, attack - progress));
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level * clamp(left / release), start + up);
    gain.gain.setValueAtTime(level * clamp(left / release), end - fade);
    gain.gain.exponentialRampToValueAtTime(0.00001, end);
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
  private announce(at: number, text: string, boarding = false) {
    const delay = this.started + at * 1000 - Date.now();
    if (delay < -480) return;
    this.timers.push(
      window.setTimeout(
        () => {
          const store = useGameStore.getState(),
            a = store.audio;
          if (store.accessibility.captionsEnabled) {
            store.setCaptionText(text);
            this.timers.push(
              window.setTimeout(() => useGameStore.getState().setCaptionText(null), boarding ? 4900 : 2600),
            );
          }
          if (!this.ctx || a.muted || !window.speechSynthesis) return;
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
  ) {
    if (!force && phase === this.phase && phase && Math.abs(this.started - started) < 220) return;
    this.stop();
    this.phase = phase;
    this.started = started;
    this.env = environment;
    this.survived = survived;
    if (!phase) return;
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
      strikes.forEach((at, i) => {
        this.cue(at, 0.22, "band", 4750, 560, 0.36, 0.003, 0.19, i ? -0.48 : 0.38);
        this.cue(at + 0.026, 1.8, "wind", 425, 62, 1.31 + i * 0.45, 0.029, 1.65, i ? -0.26 : 0.2);
        this.cue(at, 0.89, "tone", 90, 32, 0.15, 0.018, 0.82);
      });
      this.announce(callout, "MAYDAY! MAYDAY! MAYDAY!");
      for (let i = 0; i < 5; i++)
        this.cue(callout + 0.55 * i, 0.29, "tone", i % 2 ? 586 : 727, i % 2 ? 586 : 727, 0.07, 0.049, 0.2);
    } else if (phase === "CRASH") {
      this.cue(0, contact + 0.08, "wind", 1300, 3400, 0.57, 3.9, 0.15, 0.18);
      this.cue(0, contact, "tone", 61, 102, 0.119, 2, 0.18);
      this.cue(contact, 1.1, "tone", 102, 28, 0.29, 0.012, 0.87);
      this.cue(contact, 1.62, "wind", 469, 58, 1.75, 0.02, 1.41);
      if (environment === "ocean") {
        this.cue(contact + 0.09, 1.38, "band", 3571, 931, 0.49, 0.19, 1, -0.25);
        this.cue(contact + 0.57, 1.12, "wind", 236, 86, 0.78, 0.22, 0.84, 0.31, true);
      }
    } else if (phase === "RESULTS" && survived !== null) {
      this.cue(0.03, 0.68, "tone", survived ? 522 : 218, survived ? 530 : 131, 0.13, 0.04, 0.58);
    }
  }
}
export const soundEngine = new SoundEngine();
