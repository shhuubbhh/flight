import { useEffect, useMemo, useRef, useState } from "react";
import { MAX_FLIGHT_DURATION_SEC } from "@flight404/game-types";
import type { CameraMode, GamePhase, GraphicsPreset } from "@flight404/game-types";
import { advance, practiceRoom } from "../game/practice";
import { FlightScene3D, type SceneProps } from "../scenes/FlightScene3D";
import { contact, descent, emergency, departure, strikes, callout } from "../scenes/timeline";
import { ResultRevealOverlay } from "../components/ResultRevealOverlay";
import { soundEngine } from "../audio/SoundEngine";
import { useGameStore } from "../stores/useGameStore";
import { CAMERA_MODES } from "./PlayPage";

type Clip = [string, SceneProps["mode"], GamePhase, number, number, CameraMode?];
const clips: Clip[] = [
  ["Airport lobby", "airport", "LOBBY", 0, 28],
  ["Aircraft model", "inflight", "IN_FLIGHT", 0, MAX_FLIGHT_DURATION_SEC, "front"],
  ["Cabin", "cabin", "SEAT_EXCHANGE", 0, 30],
  ["Takeoff", "takeoff", "TAKEOFF", 0, departure],
  ["Normal flight", "inflight", "IN_FLIGHT", 0, MAX_FLIGHT_DURATION_SEC],
  ["Purple sunset", "hero", "LOBBY", 0, 30],
  ["Storm transformation", "mayday", "MAYDAY", 0, emergency],
  ["First lightning", "mayday", "MAYDAY", strikes[0] - 0.36, emergency],
  ["Second lightning", "mayday", "MAYDAY", strikes[1] - 0.42, emergency],
  ["Mayday announcement", "mayday", "MAYDAY", callout - 0.24, emergency],
  ["Descent", "crash", "CRASH", 0, descent],
  ["Ocean impact", "crash", "CRASH", contact - 0.54, descent],
  ["Water splash", "crash", "CRASH", contact, descent],
  ["Survivor reveal", "results", "RESULTS", 0, 12],
];
export default function CinematicPreview() {
  const room = useMemo(() => {
    let r = practiceRoom();
    while (r.phase !== "RESULTS") r = advance(r);
    return r;
  }, []);
  const [index, setIndex] = useState(0);
  const [, mode, phase, start, end] = clips[index];
  const [quality, setQuality] = useState<GraphicsPreset>("MEDIUM");
  const [camera, setCamera] = useState<CameraMode>("auto");
  const [play, setPlay] = useState(false);
  const [sound, setSound] = useState(false);
  const [restart, setRestart] = useState(0);
  const [clean, setClean] = useState(false);
  const accessibility = useGameStore((s) => s.accessibility);
  const caption = useGameStore((s) => s.captionText);
  const clock = useRef({ time: 0, orbit: false, angle: 0, height: 0, zoom: 1 }).current;
  const scrub = useRef<HTMLInputElement>(null),
    counter = useRef<HTMLOutputElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  function seek(t: number) {
    clock.time = t;
    if (scrub.current) scrub.current.value = String(t);
    if (counter.current) counter.current.value = t.toFixed(2) + " s";
    if (hud.current) hud.current.hidden = phase !== "MAYDAY" || t < callout;
  }
  function choose(i: number) {
    setIndex(i);
    setCamera(clips[i][5] ?? "auto");
    clock.orbit = i === 1;
    clock.angle = 0;
    clock.height = 0;
    clock.zoom = 1;
    seek(clips[i][3]);
    setPlay(true);
    setRestart((v) => v + 1);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "h") setClean((v) => !v);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    seek(clock.time);
    if (!play) return;
    let id = 0;
    const base = performance.now() - clock.time * 1000;
    if (sound && mode !== "hero")
      soundEngine.syncWithPhase(
        phase,
        room.passengers[0].survived,
        Date.now() - clock.time * 1000,
        "ocean",
        true,
      );
    function tick() {
      seek(Math.min(end, (performance.now() - base) / 1000));
      if (clock.time < end) id = requestAnimationFrame(tick);
      else setPlay(false);
    }
    id = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(id);
      soundEngine.syncWithPhase(null);
    };
  }, [play, index, restart, sound]);
  return (
    <div className="relative h-[100dvh] overflow-hidden bg-midnight text-pearl">
      <FlightScene3D
        key={quality}
        mode={mode}
        phase={phase}
        phaseStartedAt={0}
        capacity={room.capacity}
        lounge={room}
        passengers={room.passengers}
        myPlayerId="0"
        selectedSeat={null}
        winningSeats={mode === "results" ? room.winningSeats : []}
        cameraMode={camera}
        graphicsPreset={quality}
        crashEnvironment="ocean"
        timeOfDay="dusk"
        preview={clock}
        disableShake={accessibility.disableCameraShake}
        reducedMotion={accessibility.reducedMotion}
        reducedFlashing={accessibility.reducedFlashing}
        reducedCrashIntensity={accessibility.reducedCrashIntensity}
      />
      {mode === "results" && (
        <div className="absolute inset-0 z-20 pt-5 pb-40 overflow-y-auto">
          <ResultRevealOverlay room={room} myPlayerId="0" practice onPlayAgain={() => choose(0)} />
        </div>
      )}
      <div
        hidden
        ref={hud}
        className="absolute top-6 inset-x-0 mx-auto w-fit px-5 py-2 hud-panel text-crimson tracking-widest rounded-lg"
      >
        MAYDAY
      </div>
      {caption && <p className="absolute bottom-44 inset-x-0 mx-auto w-fit hud-panel p-2">{caption}</p>}
      <div
        hidden={clean}
        className="absolute bottom-3 inset-x-3 z-50 mx-auto max-w-4xl hud-panel p-3 rounded-2xl text-xs"
      >
        <div className="flex flex-wrap gap-2 items-center">
          <span className="font-mono text-lavender tracking-widest">404 / STUDIO</span>
          <select aria-label="Sequence" value={index} onChange={(e) => choose(+e.target.value)}>
            {clips.map(([title], i) => (
              <option value={i} key={title}>
                {title}
              </option>
            ))}
          </select>
          <select
            aria-label="Quality"
            value={quality}
            onChange={(e) => setQuality(e.target.value as GraphicsPreset)}
          >
            {["LOW", "MEDIUM", "HIGH"].map((q) => (
              <option key={q}>{q}</option>
            ))}
          </select>
          <select
            aria-label="Flight camera"
            disabled={mode !== "inflight"}
            value={camera}
            onChange={(e) => {
              clock.orbit = false;
              setCamera(e.target.value as CameraMode);
            }}
          >
            {CAMERA_MODES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <button
            className="hud-btn-primary rounded-lg px-3 py-2"
            onClick={() => {
              if (!play && clock.time >= end) seek(start);
              setPlay(!play);
            }}
          >
            {play ? "Pause" : "Play"}
          </button>
          <button
            onClick={() => {
              seek(start);
              setPlay(true);
              setRestart((v) => v + 1);
            }}
          >
            Restart
          </button>
          <label>
            <input
              type="checkbox"
              checked={sound}
              onChange={(e) => {
                if (e.target.checked) soundEngine.unlock();
                setSound(e.target.checked);
              }}
            />{" "}
            Sound
          </label>
          <span className="ml-auto text-lavender">H hides controls</span>
        </div>
        <div className="flex items-center gap-4 my-2">
          <input
            ref={scrub}
            aria-label="Phase time"
            className="accent-primary flex-1"
            type="range"
            min={0}
            max={end}
            step={0.01}
            onChange={(e) => {
              setPlay(false);
              seek(+e.target.value);
            }}
          />
          <output ref={counter} className="w-16 font-mono" />
        </div>
        <div key={index} className="flex flex-wrap gap-3">
          {(["angle", "height", "zoom"] as const).map((name, i) => (
            <label key={name}>
              {["Orbit", "Height", "Distance"][i]}{" "}
              <input
                aria-label={name}
                type="range"
                step={0.01}
                className="align-middle w-24 sm:w-36 accent-lavender"
                min={[-3.14, -5, 0.45][i]}
                max={[3.14, 12, 2.2][i]}
                defaultValue={i === 2 ? 1 : 0}
                onChange={(e) => {
                  clock.orbit = true;
                  clock[name] = +e.target.value;
                }}
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
