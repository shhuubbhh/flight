import { motion } from "framer-motion";
import { Plane, Lock, ShieldCheck } from "lucide-react";
import { FlightScene3D } from "../scenes/FlightScene3D";
import { useGameStore } from "../stores/useGameStore";
import { soundEngine } from "../audio/SoundEngine";

export function LandingPage() {
  const setRoute = useGameStore((s) => s.setRoute);
  const graphicsPreset = useGameStore((s) => s.graphicsPreset);
  const accessibility = useGameStore((s) => s.accessibility);
  const setWebglSupported = useGameStore((s) => s.setWebglSupported);

  const handleEnter = () => {
    soundEngine.unlock();
    setRoute("play");
  };

  return (
    <div className="relative w-full h-screen overflow-hidden">
      {/* Live 3D Hero Aircraft above Clouds */}
      <div className="absolute inset-0">
        <FlightScene3D
          mode="hero"
          phase="LOBBY"
          phaseStartedAt={Date.now()}
          capacity={36}
          passengers={[]}
          selectedSeat={null}
          winningSeats={[]}
          cameraMode="auto"
          graphicsPreset={graphicsPreset}
          crashEnvironment="ocean"
          timeOfDay="dusk"
          disableShake={accessibility.disableCameraShake}
          reducedMotion={accessibility.reducedMotion}
          reducedCrashIntensity={accessibility.reducedCrashIntensity}
          onWebglError={() => setWebglSupported(false)}
        />
      </div>

      {/* Atmospheric gradient vignette so typography pops cleanly */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#080F1E] via-[#080F1E]/25 to-[#080F1E]/55 pointer-events-none" />

      {/* Hero Foreground */}
      <div className="relative z-10 h-full flex flex-col items-center justify-end pb-20 sm:pb-24 px-4 text-center">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="max-w-2xl space-y-5"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#080F1E]/70 border border-[#38BDF8]/35 text-[11px] font-mono uppercase tracking-[0.2em] text-[#38BDF8]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8] animate-pulse" />
            Real-Time Multiplayer · Free To Play
          </div>

          <h1 className="font-display font-bold text-5xl sm:text-7xl tracking-[0.12em] text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.65)]">
            FLIGHT <span className="text-[#38BDF8]">404</span>
          </h1>

          <div className="font-display font-semibold text-lg sm:text-2xl tracking-[0.22em] text-amber-400 uppercase">
            Your Seat. Your Fate.
          </div>

          <p className="text-sm sm:text-base text-slate-200 max-w-lg mx-auto leading-relaxed">
            Board the flight. Trade your seat. Trust your luck. Experience a cinematic 3D voyage where every outcome is powered by verifiable randomness.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleEnter}
              className="w-full sm:w-auto px-8 py-3.5 rounded-xl hud-btn-primary text-sm flex items-center justify-center gap-2 uppercase tracking-wider font-display"
            >
              <Plane className="w-4 h-4 -rotate-45" />
              Board a Flight
            </button>
            <button
              type="button"
              onClick={handleEnter}
              className="w-full sm:w-auto px-7 py-3.5 rounded-xl hud-panel hover:bg-[#14243D]/90 border border-white/25 text-white text-sm font-display font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition"
            >
              <Lock className="w-4 h-4 text-[#38BDF8]" />
              Create Private Flight
            </button>
          </div>

          <div className="pt-4 flex items-center justify-center gap-2 text-[11px] text-slate-300/90">
            <ShieldCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Randomness powered by Pyth Entropy</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
