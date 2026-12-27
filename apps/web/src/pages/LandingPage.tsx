import { motion } from "framer-motion";
import { Plane, Bot, ShieldCheck } from "lucide-react";
import { FlightScene3D } from "../scenes/FlightScene3D";
import { useGameStore } from "../stores/useGameStore";
import { soundEngine } from "../audio/SoundEngine";

export function LandingPage() {
  const setRoute = useGameStore((s) => s.setRoute);
  const graphicsPreset = useGameStore((s) => s.graphicsPreset);
  const accessibility = useGameStore((s) => s.accessibility);
  const setWebglSupported = useGameStore((s) => s.setWebglSupported);

  const room = useGameStore((s) => s.room);
  const handleEnter = () => {
    soundEngine.unlock();
    setRoute("play");
  };

  return (
    <div className="relative w-full h-[100svh] min-h-[540px] overflow-hidden">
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
          reducedFlashing={accessibility.reducedFlashing} disableShake={accessibility.disableCameraShake}
          reducedMotion={accessibility.reducedMotion}
          reducedCrashIntensity={accessibility.reducedCrashIntensity}
          onWebglError={() => setWebglSupported(false)}
        />
      </div>

      <div className="hero-shade absolute inset-0 pointer-events-none" />
      <motion.section
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: accessibility.reducedMotion ? 0 : 0.6 }}
        className="flight-intro"
      >
        <div className="flex items-center gap-3 text-xs uppercase font-mono tracking-[.2em] text-lavender">
          <span className="w-9 h-px bg-lavender" /> Survival in the sky
        </div>
        <h1>
          FLIGHT <span>404</span>
        </h1>
        <p className="font-semibold text-lg text-white">Your seat. Your fate.</p>
        <p className="text-sm mt-1 mb-5 text-slate-200">Trade seats before takeoff. Only a few survive.</p>
        <div className="flex gap-2">
          <button type="button" onClick={handleEnter} className="hud-btn-primary">
            <Plane size={17} />
            {room ? "Resume flight" : "Multiplayer"}
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              setRoute("practice");
            }}
            className="bg-slate-950/50 border border-white/40 hover:bg-slate-800"
          >
            <Bot size={17} />
            Solo practice
          </button>
        </div>
        <div className="mt-5 flex gap-2 items-center text-[11px] text-slate-300">
          <ShieldCheck size={15} className="text-violet-300" /> Pyth Entropy for verified flights · Practice runs
          locally
        </div>
      </motion.section>
    </div>
  );
}
