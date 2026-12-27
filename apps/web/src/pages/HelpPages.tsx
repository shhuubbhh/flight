import { ShieldCheck, Volume2, Monitor, Accessibility, Plane, ArrowLeftRight, Sparkles } from "lucide-react";
import type { GraphicsPreset } from "@flight404/game-types";
import { useGameStore } from "../stores/useGameStore";

export function HowToPlayPage() {
  const steps = [
    {
      icon: Plane,
      title: "1. Board the Flight",
      desc: "Enter your passenger name, pick an avatar, and join a public flight or create a private room with a shareable code.",
    },
    {
      icon: Sparkles,
      title: "2. Verifiable Seat Assignment",
      desc: "When boarding closes, Seed A (Pyth Entropy V2) deterministically shuffles passengers into standard A–F seats.",
    },
    {
      icon: ArrowLeftRight,
      title: "3. Negotiate Seat Exchanges",
      desc: "Select an occupied seat in the cabin or 2D map and request a swap. The other passenger can accept or reject it. You can cancel while waiting. Pending requests expire when the 30-second window closes.",
    },
    {
      icon: ShieldCheck,
      title: "4. Fly, Crash & Verify",
      desc: "Seed B gives each flight an equal chance of lasting 15, 16, 17, 18, 19 or 20 seconds. The exact duration stays hidden until results. After impact, fresh Seed C selects the exact survivor seats—anyone can recompute them on Verify Flight.",
    },
  ];

  return (
    <div className="min-h-screen pt-24 pb-24 px-4 max-w-4xl mx-auto space-y-6">
      <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-wider text-white">
        HOW TO <span className="text-lavender">PLAY</span>
      </h1>
      <p className="text-slate-300">
        Solo practice runs locally with eleven simulated passengers. Pick an occupied seat to trade, then lock
        seats or let the timer expire. Practice flights have no on-chain record.
      </p>
      <div className="grid sm:grid-cols-2 gap-4">
        {steps.map(({ icon: Icon, title, desc }) => (
          <div key={title} className="hud-panel rounded-2xl p-5 space-y-2">
            <Icon className="w-6 h-6 text-lavender" />
            <h2 className="font-display font-bold text-lg text-white">{title}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">{desc}</p>
          </div>
        ))}
      </div>
      <div className="hud-panel rounded-2xl p-5 text-sm text-slate-300 space-y-2">
        <div className="font-display font-bold text-white uppercase tracking-wider">
          Free-To-Play Philosophy
        </div>
        <p>
          Flight 404 has no betting, tokens, financial stakes, or monetary rewards. Every occupied seat has an
          identical mathematical chance of surviving.
        </p>
        <p className="text-lavender font-medium">
          “Your seat is your choice. Your fate is decided by verifiable randomness.”
        </p>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const graphicsPreset = useGameStore((s) => s.graphicsPreset);
  const setGraphicsPreset = useGameStore((s) => s.setGraphicsPreset);
  const audio = useGameStore((s) => s.audio);
  const updateAudio = useGameStore((s) => s.updateAudio);
  const accessibility = useGameStore((s) => s.accessibility);
  const updateAccessibility = useGameStore((s) => s.updateAccessibility);

  return (
    <div className="min-h-screen pt-24 pb-24 px-4 max-w-3xl mx-auto space-y-6">
      <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-wider text-white">
        GAME <span className="text-lavender">SETTINGS</span>
      </h1>

      {/* Graphics */}
      <div className="hud-panel rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 font-display font-bold text-white">
          <Monitor className="w-4 h-4 text-lavender" /> Graphics Preset
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {(["LOW", "MEDIUM", "HIGH"] as GraphicsPreset[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setGraphicsPreset(p)}
              className={`py-2.5 rounded-xl text-xs font-mono font-bold border transition ${
                graphicsPreset === p
                  ? "bg-lavender text-midnight border-lavender"
                  : "bg-white/5 text-slate-300 border-white/10 hover:bg-white/10"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Audio */}
      <div className="hud-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 font-display font-bold text-white">
          <Volume2 className="w-4 h-4 text-lavender" /> Audio Controls
        </div>
        <div className="space-y-3 text-xs">
          {(
            [
              ["masterVolume", "Master Volume"],
              ["musicVolume", "Ambience & Music"],
              ["sfxVolume", "Sound Effects"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="block space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>{label}</span>
                <span className="font-mono">{Math.round(audio[key] * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audio[key]}
                onChange={(e) => updateAudio({ [key]: Number(e.target.value) })}
                className="w-full accent-lavender"
              />
            </label>
          ))}
          <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={audio.muted}
              onChange={(e) => updateAudio({ muted: e.target.checked })}
              className="accent-lavender"
            />
            Mute all audio
          </label>
          <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={audio.reducedIntensity}
              onChange={(e) => updateAudio({ reducedIntensity: e.target.checked })}
              className="accent-lavender"
            />
            Reduced-intensity audio mode
          </label>
        </div>
      </div>

      {/* Accessibility */}
      <div className="hud-panel rounded-2xl p-5 space-y-3 text-xs">
        <div className="flex items-center gap-2 font-display font-bold text-white text-sm">
          <Accessibility className="w-4 h-4 text-lavender" /> Accessibility
        </div>
        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={accessibility.reducedMotion}
            onChange={(e) => updateAccessibility({ reducedMotion: e.target.checked })}
            className="accent-lavender"
          />
          Reduced motion mode
        </label>
        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={!!accessibility.reducedFlashing}
            onChange={(e) => updateAccessibility({ reducedFlashing: e.target.checked })}
            className="accent-lavender"
          />
          Reduce lightning flashes and warning lights
        </label>
        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={accessibility.disableCameraShake}
            onChange={(e) => updateAccessibility({ disableCameraShake: e.target.checked })}
            className="accent-lavender"
          />
          Disable camera shake
        </label>
        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={accessibility.reducedCrashIntensity}
            onChange={(e) => updateAccessibility({ reducedCrashIntensity: e.target.checked })}
            className="accent-lavender"
          />
          Reduced-intensity crash animation
        </label>
        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={accessibility.captionsEnabled}
            onChange={(e) => updateAccessibility({ captionsEnabled: e.target.checked })}
            className="accent-lavender"
          />
          Show captions for captain announcements
        </label>
      </div>
    </div>
  );
}
