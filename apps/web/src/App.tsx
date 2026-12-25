import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Navbar } from "./components/Navbar";
import { LandingPage } from "./pages/LandingPage";
import { PlayPage } from "./pages/PlayPage";
import { VerifyPage } from "./pages/VerifyPage";
import {
  HistoryPage,
  HowToPlayPage,
  LeaderboardPage,
  SettingsPage,
} from "./pages/HistoryLeaderboardPages";
import { API_URL, socketClient } from "./multiplayer/socketClient";
import { useGameStore } from "./stores/useGameStore";
import type { ServerConfigInfo } from "@flight404/game-types";

export function App() {
  const route = useGameStore((s) => s.route);
  const setRoute = useGameStore((s) => s.setRoute);
  const setServerConfig = useGameStore((s) => s.setServerConfig);
  const toasts = useGameStore((s) => s.toasts);
  const dismissToast = useGameStore((s) => s.dismissToast);

  useEffect(() => {
    socketClient.connect();
    fetch(`${API_URL}/api/config`)
      .then((r) => r.json())
      .then((cfg: ServerConfigInfo) => setServerConfig(cfg))
      .catch(() => undefined);

    // Handle shareable verification links (/?verify=flt_...)
    const params = new URLSearchParams(window.location.search);
    const verifyId = params.get("verify");
    if (verifyId) {
      setRoute("verify", verifyId);
    }
  }, [setRoute, setServerConfig]);

  return (
    <div className="min-h-screen bg-[#080F1E] text-[#F8FAFC] relative">
      <Navbar />

      <main>
        {route === "landing" && <LandingPage />}
        {route === "play" && <PlayPage />}
        {route === "history" && <HistoryPage />}
        {route === "leaderboard" && <LeaderboardPage />}
        {route === "verify" && <VerifyPage />}
        {route === "howto" && <HowToPlayPage />}
        {route === "settings" && <SettingsPage />}
      </main>

      {/* Toasts */}
      <div className="fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 w-[calc(100vw-32px)] max-w-md pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.button
              key={t.id}
              type="button"
              onClick={() => dismissToast(t.id)}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className={`pointer-events-auto text-xs font-medium px-4 py-2.5 rounded-xl shadow-xl border backdrop-blur-md text-left ${
                t.tone === "success"
                  ? "bg-[#052E16]/90 border-[#22C55E]/50 text-[#86EFAC]"
                  : t.tone === "error"
                    ? "bg-[#450A0A]/90 border-[#EF4444]/50 text-[#FCA5A5]"
                    : t.tone === "warning"
                      ? "bg-[#451A03]/90 border-[#F59E0B]/50 text-[#FCD34D]"
                      : "bg-[#0E1A30]/92 border-[#38BDF8]/40 text-slate-100"
              }`}
            >
              {t.message}
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default App;
