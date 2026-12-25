import { Plane, History, Trophy, ShieldCheck, BookOpen, Settings, AlertTriangle } from "lucide-react";
import { useGameStore, type AppRoute } from "../stores/useGameStore";

const NAV_ITEMS: Array<{ id: AppRoute; label: string; icon: typeof Plane }> = [
  { id: "play", label: "Play", icon: Plane },
  { id: "history", label: "History", icon: History },
  { id: "leaderboard", label: "Leaderboard", icon: Trophy },
  { id: "verify", label: "Verify Flight", icon: ShieldCheck },
  { id: "howto", label: "How to Play", icon: BookOpen },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Navbar() {
  const route = useGameStore((s) => s.route);
  const setRoute = useGameStore((s) => s.setRoute);
  const connected = useGameStore((s) => s.connected);
  const serverConfig = useGameStore((s) => s.serverConfig);

  const isMock = serverConfig?.randomnessMode === "MOCK";

  return (
    <header className="fixed top-0 left-0 right-0 z-40">
      {isMock && (
        <div className="bg-[#F59E0B]/95 text-[#1c1002] text-[11px] font-bold tracking-wider uppercase py-1 px-3 flex items-center justify-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          MOCK RANDOMNESS — DEVELOPMENT MODE (NOT BLOCKCHAIN-VERIFIED)
        </div>
      )}
      <nav className="hud-panel border-x-0 border-t-0 px-3 sm:px-6 h-14 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setRoute("landing")}
          className="flex items-center gap-2.5 group focus:outline-none"
        >
          <span className="w-8 h-8 rounded-lg bg-[#38BDF8]/15 border border-[#38BDF8]/40 flex items-center justify-center text-[#38BDF8] group-hover:bg-[#38BDF8]/25 transition">
            <Plane className="w-4 h-4 -rotate-45" />
          </span>
          <span className="font-display font-bold tracking-[0.14em] text-base sm:text-lg text-white">
            FLIGHT <span className="text-[#38BDF8]">404</span>
          </span>
        </button>

        <div className="hidden md:flex items-center gap-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = route === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setRoute(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition ${
                  active
                    ? "bg-[#38BDF8]/20 text-[#38BDF8] border border-[#38BDF8]/40"
                    : "text-slate-300 hover:text-white hover:bg-white/5 border border-transparent"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span
            className="flex items-center gap-1.5 text-[11px] font-mono text-slate-300 px-2 py-1 rounded bg-white/5 border border-white/10"
            title={connected ? "Connected to multiplayer server" : "Reconnecting..."}
          >
            <span
              className={`w-2 h-2 rounded-full ${connected ? "bg-[#22C55E]" : "bg-[#F59E0B] animate-pulse"}`}
            />
            <span className="hidden sm:inline">{connected ? "LIVE" : "SYNC"}</span>
          </span>
        </div>
      </nav>

      {/* Mobile Bottom Nav */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 hud-panel border-x-0 border-b-0 flex items-center justify-around py-1.5 px-1">
        {NAV_ITEMS.slice(0, 5).map(({ id, label, icon: Icon }) => {
          const active = route === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setRoute(id)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded text-[10px] ${
                active ? "text-[#38BDF8]" : "text-slate-400"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label.split(" ")[0]}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
}
