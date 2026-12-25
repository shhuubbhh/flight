import { useEffect, useState } from "react";
import { ShieldCheck, Trophy, Volume2, Monitor, Accessibility, Plane, ArrowLeftRight, Sparkles } from "lucide-react";
import type {
  FlightHistoryEntry,
  GraphicsPreset,
  LeaderboardEntry,
  LeaderboardMetric,
  LeaderboardPeriod,
} from "@flight404/game-types";
import { getAvatar } from "@flight404/shared";
import { API_URL } from "../multiplayer/socketClient";
import { useGameStore } from "../stores/useGameStore";

export function HistoryPage() {
  const [flights, setFlights] = useState<FlightHistoryEntry[]>([]);
  const setRoute = useGameStore((s) => s.setRoute);

  useEffect(() => {
    fetch(`${API_URL}/api/flights/history?limit=40`)
      .then((r) => r.json())
      .then((d) => setFlights(d.flights ?? []))
      .catch(() => undefined);
  }, []);

  return (
    <div className="min-h-screen pt-24 pb-24 px-4 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-wider text-white">
          FLIGHT <span className="text-[#38BDF8]">HISTORY</span>
        </h1>
        <p className="text-sm text-slate-400 mt-1">Completed flights and public verification links.</p>
      </div>

      {flights.length === 0 ? (
        <div className="hud-panel rounded-2xl p-10 text-center text-sm text-slate-400">
          No completed flights yet. Board a flight to make history!
        </div>
      ) : (
        <div className="space-y-3">
          {flights.map((f) => (
            <div key={f.flightId} className="hud-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-display font-bold text-lg text-[#38BDF8]">{f.flightNumber}</span>
                  <span className="text-sm font-semibold text-white">{f.roomName}</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-slate-300">
                    {f.randomnessMode}
                  </span>
                </div>
                <div className="text-xs font-mono text-slate-400 mt-1">
                  {f.survivorCount}/{f.passengerCount} survived · Winning seats:{" "}
                  <span className="text-[#22C55E]">{f.winningSeats.join(", ")}</span> ·{" "}
                  {f.crashEnvironment}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRoute("verify", f.flightId)}
                className="px-4 py-2 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/40 text-[#38BDF8] hover:bg-[#38BDF8]/25 text-xs font-semibold flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Verify
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LeaderboardPage() {
  const [metric, setMetric] = useState<LeaderboardMetric>("survivals");
  const [period, setPeriod] = useState<LeaderboardPeriod>("all");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    fetch(`${API_URL}/api/leaderboard?metric=${metric}&period=${period}`)
      .then((r) => r.json())
      .then((d) => setEntries(d.entries ?? []))
      .catch(() => undefined);
  }, [metric, period]);

  return (
    <div className="min-h-screen pt-24 pb-24 px-4 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-wider text-white flex items-center gap-2.5">
            <Trophy className="w-8 h-8 text-[#F59E0B]" /> LEADERBOARD
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Survival rate requires at least 3 completed flights.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={metric}
            onChange={(e) => setMetric(e.target.value as LeaderboardMetric)}
            className="px-3 py-2 rounded-xl bg-[#0E1A30] border border-white/15 text-xs text-white"
          >
            <option value="survivals">Most Survived</option>
            <option value="survivalRate">Survival Rate (%)</option>
            <option value="longestStreak">Longest Streak</option>
            <option value="totalFlights">Most Flights</option>
            <option value="savedByExchange">Saved by Exchange</option>
          </select>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as LeaderboardPeriod)}
            className="px-3 py-2 rounded-xl bg-[#0E1A30] border border-white/15 text-xs text-white"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="all">All Time</option>
          </select>
        </div>
      </div>

      <div className="hud-panel rounded-2xl overflow-hidden">
        {entries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            Complete a flight to climb the rankings!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-white/5 text-[11px] font-mono uppercase text-slate-400">
                <tr>
                  <th className="py-3 px-4 text-left">#</th>
                  <th className="py-3 px-4 text-left">Passenger</th>
                  <th className="py-3 px-4 text-right">Survived</th>
                  <th className="py-3 px-4 text-right">Flights</th>
                  <th className="py-3 px-4 text-right">Rate</th>
                  <th className="py-3 px-4 text-right">Streak</th>
                  <th className="py-3 px-4 text-right">Swaps</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-mono text-xs">
                {entries.map((e) => {
                  const av = getAvatar(e.avatarId);
                  return (
                    <tr key={e.playerId} className="hover:bg-white/5">
                      <td className="py-3 px-4 text-[#F59E0B] font-bold">{e.rank}</td>
                      <td className="py-3 px-4 font-sans text-white flex items-center gap-2">
                        <span>{av.emoji}</span>
                        <span>{e.displayName}</span>
                      </td>
                      <td className="py-3 px-4 text-right text-[#22C55E] font-bold">{e.totalSurvivals}</td>
                      <td className="py-3 px-4 text-right text-slate-300">{e.totalFlights}</td>
                      <td className="py-3 px-4 text-right text-[#38BDF8]">{e.survivalRate}%</td>
                      <td className="py-3 px-4 text-right text-slate-200">{e.longestStreak}</td>
                      <td className="py-3 px-4 text-right text-slate-300">{e.totalExchanges}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function HowToPlayPage() {
  const steps = [
    { icon: Plane, title: "1. Board the Flight", desc: "Enter your passenger name, pick an avatar, and join a public flight or create a private room with a shareable code." },
    { icon: Sparkles, title: "2. Verifiable Seat Assignment", desc: "When boarding closes, Seed A (Pyth Entropy V2) deterministically shuffles passengers into standard A–F seats." },
    { icon: ArrowLeftRight, title: "3. Negotiate Seat Exchanges", desc: "During the 30-second window, chat and propose mutual-consent swaps inside the 3D cabin or 2D seat map before seats lock forever." },
    { icon: ShieldCheck, title: "4. Fly, Crash & Verify", desc: "Seed B sets the hidden 30–60s flight duration. After impact, fresh Seed C selects the exact survivor seats—anyone can recompute them on Verify Flight." },
  ];

  return (
    <div className="min-h-screen pt-24 pb-24 px-4 max-w-4xl mx-auto space-y-6">
      <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-wider text-white">
        HOW TO <span className="text-[#38BDF8]">PLAY</span>
      </h1>
      <div className="grid sm:grid-cols-2 gap-4">
        {steps.map(({ icon: Icon, title, desc }) => (
          <div key={title} className="hud-panel rounded-2xl p-5 space-y-2">
            <Icon className="w-6 h-6 text-[#38BDF8]" />
            <h2 className="font-display font-bold text-lg text-white">{title}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">{desc}</p>
          </div>
        ))}
      </div>
      <div className="hud-panel rounded-2xl p-5 text-sm text-slate-300 space-y-2">
        <div className="font-display font-bold text-white uppercase tracking-wider">Free-To-Play Philosophy</div>
        <p>
          Flight 404 has no betting, tokens, financial stakes, or monetary rewards. Every occupied seat has an identical mathematical chance of surviving.
        </p>
        <p className="text-[#38BDF8] font-medium">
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
        GAME <span className="text-[#38BDF8]">SETTINGS</span>
      </h1>

      {/* Graphics */}
      <div className="hud-panel rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 font-display font-bold text-white">
          <Monitor className="w-4 h-4 text-[#38BDF8]" /> Graphics Preset
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {(["LOW", "MEDIUM", "HIGH"] as GraphicsPreset[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setGraphicsPreset(p)}
              className={`py-2.5 rounded-xl text-xs font-mono font-bold border transition ${
                graphicsPreset === p
                  ? "bg-[#38BDF8] text-[#04101f] border-[#38BDF8]"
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
          <Volume2 className="w-4 h-4 text-[#38BDF8]" /> Audio Controls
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
                className="w-full accent-[#38BDF8]"
              />
            </label>
          ))}
          <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
            <input type="checkbox" checked={audio.muted} onChange={(e) => updateAudio({ muted: e.target.checked })} className="accent-[#38BDF8]" />
            Mute all audio
          </label>
          <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
            <input type="checkbox" checked={audio.reducedIntensity} onChange={(e) => updateAudio({ reducedIntensity: e.target.checked })} className="accent-[#38BDF8]" />
            Reduced-intensity audio mode
          </label>
        </div>
      </div>

      {/* Accessibility */}
      <div className="hud-panel rounded-2xl p-5 space-y-3 text-xs">
        <div className="flex items-center gap-2 font-display font-bold text-white text-sm">
          <Accessibility className="w-4 h-4 text-[#38BDF8]" /> Accessibility
        </div>
        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
          <input type="checkbox" checked={accessibility.reducedMotion} onChange={(e) => updateAccessibility({ reducedMotion: e.target.checked })} className="accent-[#38BDF8]" />
          Reduced motion mode
        </label>
        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
          <input type="checkbox" checked={accessibility.disableCameraShake} onChange={(e) => updateAccessibility({ disableCameraShake: e.target.checked })} className="accent-[#38BDF8]" />
          Disable camera shake
        </label>
        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
          <input type="checkbox" checked={accessibility.reducedCrashIntensity} onChange={(e) => updateAccessibility({ reducedCrashIntensity: e.target.checked })} className="accent-[#38BDF8]" />
          Reduced-intensity crash animation
        </label>
        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
          <input type="checkbox" checked={accessibility.captionsEnabled} onChange={(e) => updateAccessibility({ captionsEnabled: e.target.checked })} className="accent-[#38BDF8]" />
          Show captions for captain announcements
        </label>
      </div>
    </div>
  );
}
