import { Howl } from "howler";
import type { GamePhase } from "@flight404/game-types";
import { useGameStore } from "../stores/useGameStore";

/**
 * Flight 404 Layered Audio Engine (Howler.js + synthesized Web Audio WAV buffers).
 * 100% original generated audio — zero copyrighted external dependencies.
 * Respects browser autoplay restrictions, master/music/SFX sliders, mute, and reduced intensity.
 */
function makeNoiseBufferWav(durationSec: number, sampleRate: number, filterFn: (s: number, t: number) => number): string {
  const numSamples = Math.floor(durationSec * sampleRate);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);

  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };

  let lp = 0;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const white = nextRand();
    lp = lp * 0.96 + white * 0.04;
    const raw = Math.max(-1, Math.min(1, filterFn(lp, t)));
    view.setInt16(44 + i * 2, Math.round(raw * 32767), true);
  }

  const blob = new Blob([buffer], { type: "audio/wav" });
  return URL.createObjectURL(blob);
}

class SoundEngine {
  private unlocked = false;
  private cabinLoop: Howl | null = null;
  private alarmLoop: Howl | null = null;
  private engineTone: Howl | null = null;
  private lastPhase: GamePhase | null = null;

  unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;

    try {
      const cabinUrl = makeNoiseBufferWav(3, 22050, (lp) => lp * 0.55);
      this.cabinLoop = new Howl({ src: [cabinUrl], loop: true, volume: 0.14 });

      const engineUrl = makeNoiseBufferWav(2, 22050, (lp, t) => {
        const hum = Math.sin(2 * Math.PI * 64 * t) * 0.25 + Math.sin(2 * Math.PI * 128 * t) * 0.1;
        return (hum + lp * 0.4) * 0.5;
      });
      this.engineTone = new Howl({ src: [engineUrl], loop: true, volume: 0.1 });

      const alarmUrl = makeNoiseBufferWav(0.8, 22050, (_lp, t) => {
        const freq = t < 0.4 ? 760 : 540;
        const env = Math.sin(Math.PI * ((t % 0.4) / 0.4));
        return Math.sin(2 * Math.PI * freq * t) * env * 0.35;
      });
      this.alarmLoop = new Howl({ src: [alarmUrl], loop: true, volume: 0.16 });
    } catch {
      // Audio unavailable
    }
  }

  private effectiveVol(type: "music" | "sfx", base: number): number {
    const a = useGameStore.getState().audio;
    if (a.muted) return 0;
    const channel = type === "music" ? a.musicVolume : a.sfxVolume;
    const intensity = a.reducedIntensity ? 0.5 : 1;
    return Math.max(0, Math.min(1, base * a.masterVolume * channel * intensity));
  }

  playTone(freq: number, durationMs: number, type: OscillatorType = "sine", vol = 0.18): void {
    if (!this.unlocked) return;
    const eff = this.effectiveVol("sfx", vol);
    if (eff <= 0.001) return;
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(eff, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationMs / 1000 + 0.02);
      setTimeout(() => void ctx.close(), durationMs + 120);
    } catch {
      // ignore
    }
  }

  playSeatbeltDing(): void {
    this.playTone(988, 220, "sine", 0.22);
    setTimeout(() => this.playTone(784, 340, "sine", 0.2), 200);
  }

  playSwapConfirm(): void {
    this.playTone(523, 120, "triangle", 0.18);
    setTimeout(() => this.playTone(659, 140, "triangle", 0.2), 90);
    setTimeout(() => this.playTone(784, 200, "triangle", 0.2), 180);
  }

  playImpact(): void {
    if (!this.unlocked) return;
    const eff = this.effectiveVol("sfx", 0.45);
    if (eff <= 0.001) return;
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(110, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(28, ctx.currentTime + 1.1);
      gain.gain.setValueAtTime(eff, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 1.25);
      setTimeout(() => void ctx.close(), 1400);
    } catch {
      // ignore
    }
  }

  playVictoryChord(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 700, "triangle", 0.18), i * 110);
    });
  }

  playEliminatedTone(): void {
    this.playTone(220, 420, "sine", 0.16);
    setTimeout(() => this.playTone(174.61, 650, "sine", 0.15), 240);
  }

  speakAnnouncement(text: string): void {
    const store = useGameStore.getState();
    if (store.accessibility.captionsEnabled) {
      store.setCaptionText(text);
      setTimeout(() => {
        if (useGameStore.getState().captionText === text) {
          useGameStore.getState().setCaptionText(null);
        }
      }, 6500);
    }
    if (!this.unlocked || store.audio.muted || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 0.96;
      utter.pitch = 0.9;
      utter.volume = Math.min(1, store.audio.masterVolume * store.audio.sfxVolume);
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore
    }
  }

  syncWithPhase(phase: GamePhase | null, survived?: boolean | null): void {
    if (!this.unlocked) return;
    const ambientVol = this.effectiveVol("music", 0.22);
    const engineVol = this.effectiveVol("sfx", 0.18);
    const alarmVol = this.effectiveVol("sfx", 0.2);

    if (this.cabinLoop) this.cabinLoop.volume(ambientVol);
    if (this.engineTone) this.engineTone.volume(engineVol);
    if (this.alarmLoop) this.alarmLoop.volume(alarmVol);

    const entering = phase !== this.lastPhase;
    this.lastPhase = phase;

    if (!phase || phase === "LOBBY" || phase === "COMPLETED" || phase === "CANCELLED") {
      this.cabinLoop?.stop();
      this.engineTone?.stop();
      this.alarmLoop?.stop();
      return;
    }

    if (phase === "TAKEOFF") {
      if (!this.engineTone?.playing()) this.engineTone?.play();
      if (!this.cabinLoop?.playing()) this.cabinLoop?.play();
      this.alarmLoop?.stop();
      if (entering) {
        this.playSeatbeltDing();
        this.speakAnnouncement(
          "Ladies and gentlemen, welcome aboard Flight 404. Please fasten your seatbelts. We are ready for departure."
        );
      }
    } else if (phase === "IN_FLIGHT") {
      if (!this.cabinLoop?.playing()) this.cabinLoop?.play();
      if (!this.engineTone?.playing()) this.engineTone?.play();
      this.alarmLoop?.stop();
      if (entering) this.playSeatbeltDing();
    } else if (phase === "MAYDAY") {
      if (!this.alarmLoop?.playing()) this.alarmLoop?.play();
      if (entering) {
        this.speakAnnouncement("MAYDAY! MAYDAY! Brace for emergency descent.");
      }
    } else if (phase === "CRASH") {
      this.engineTone?.stop();
      if (entering) this.playImpact();
    } else if (phase === "RESULTS") {
      this.alarmLoop?.stop();
      this.cabinLoop?.stop();
      this.engineTone?.stop();
      if (entering && survived !== undefined && survived !== null) {
        if (survived) this.playVictoryChord();
        else this.playEliminatedTone();
      }
    }
  }
}

export const soundEngine = new SoundEngine();
