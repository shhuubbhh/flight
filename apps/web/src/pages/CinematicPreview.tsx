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

type Clip = [string, SceneProps["mode"], GamePhase, number, number, CameraMode?, string?];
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
  ["Port artwork", "inflight", "IN_FLIGHT", 0, 20, "auto", "port"],
  ["Starboard artwork", "inflight", "IN_FLIGHT", 0, 20, "auto", "starboard"],
  ["Tail · port", "inflight", "IN_FLIGHT", 0, 20, "auto", "tail-port"],
  ["Tail · starboard", "inflight", "IN_FLIGHT", 0, 20, "auto", "tail-starboard"],
  ["Engine detail", "inflight", "IN_FLIGHT", 0, 20, "auto", "engine"],
  ["360° inspection", "inflight", "IN_FLIGHT", 0, 18, "auto", "orbit"],
  ["Cloud interaction", "inflight", "IN_FLIGHT", 4, 8],
  ["Camera transitions", "inflight", "IN_FLIGHT", 5, 20],
  ["Complete sequence", "airport", "LOBBY", 0, 50],
];
export default function CinematicPreview() {
  const room = useMemo(() => {
    let r = practiceRoom();
    while (r.phase !== "RESULTS") r = advance(r);
    return r;
  }, []);
  const [index, setIndex] = useState(0);
  const [title, clipMode, clipPhase, start, stop] = clips[index];
  const full = title === "Complete sequence";
  const [duration, setDuration] = useState(17);
  const [speed, setSpeed] = useState(1);
  const [segment, setSegment] = useState(0);
  const sequence = useMemo(
    () =>
      [
        [0, "airport", "LOBBY"],
        [3, "cabin", "SEAT_EXCHANGE"],
        [5, "takeoff", "TAKEOFF"],
        [5 + departure, "inflight", "IN_FLIGHT"],
        [5 + departure + duration, "mayday", "MAYDAY"],
        [5 + departure + duration + emergency, "crash", "CRASH"],
        [5 + departure + duration + emergency + descent, "results", "RESULTS"],
      ] as const,
    [duration],
  );
  const [, mode, phase] = full ? sequence[segment] : [0, clipMode, clipPhase];
  const end = full
    ? sequence[6][0] + 3
    : clipMode === "inflight" && !title.includes("360")
      ? Math.min(duration, stop)
      : stop;
  const [quality, setQuality] = useState<GraphicsPreset>("MEDIUM");
  const [camera, setCamera] = useState<CameraMode>("auto");
  const [play, setPlay] = useState(false);
  const [sound, setSound] = useState(false);
  const [restart, setRestart] = useState(0);
  const [clean, setClean] = useState(false);
  const accessibility = useGameStore((s) => s.accessibility);
  const caption = useGameStore((s) => s.captionText);
  const meters = useRef<HTMLOutputElement>(null);
  const clock = useRef({
    time: 0,
    orbit: false,
    angle: 0,
    height: 0,
    zoom: 1,
    revision: 0,
    focus: "",
    duration,
    paused: true,
    stats(fps: number, calls: number) {
      if (meters.current) meters.current.value = fps.toFixed(1) + " FPS · " + calls + " draws";
    },
  }).current;
  clock.duration = duration;
  clock.paused = !play;
  clock.focus = camera === "auto" ? (clips[index][6] ?? "") : "";
  const position = useRef(0);
  const preview = useMemo(
    () =>
      Object.assign(clock, {
        at: (view: SceneProps["mode"]) => {
          if (!full) return clock.time;
          const offset = sequence.findIndex(([, m]) => view === m);
          return Math.max(0, position.current - (sequence[offset]?.[0] ?? 0));
        },
      }),
    [clock, full, sequence],
  );
  const scrub = useRef<HTMLInputElement>(null),
    counter = useRef<HTMLOutputElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  function seek(time: number, cut = false) {
    position.current = time;
    if (cut) clock.revision++;
    let step = 0;
    if (full) while (step < 6 && time >= sequence[step + 1][0]) step++;
    if (step !== segment) setSegment(step);
    clock.time = time - (full ? sequence[step][0] : 0);
    if (scrub.current) scrub.current.value = String(time);
    if (counter.current) counter.current.value = time.toFixed(2) + " s";
    if (hud.current)
      hud.current.hidden = clean || (full ? sequence[step][2] : phase) !== "MAYDAY" || clock.time < callout;
  }
  function choose(i: number) {
    setIndex(i);
    setSegment(0);
    setCamera(clips[i][5] ?? "auto");
    Object.assign(clock, { orbit: false, angle: 0, height: 0, zoom: 1, time: clips[i][3] });
    position.current = clock.time;
    clock.revision++;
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
    seek(Math.min(end, position.current));
    if (!play) return;
    let id = 0;
    const base = performance.now() - (position.current * 1000) / speed;
    function tick() {
      const t = Math.min(end, ((performance.now() - base) * speed) / 1000);
      seek(t);
      if (t < end) id = requestAnimationFrame(tick);
      else setPlay(false);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [play, index, restart, speed, duration, clean, segment]);
  useEffect(() => {
    if (play && sound && mode !== "hero")
      soundEngine.syncWithPhase(
        phase,
        room.passengers[0].survived,
        Date.now() - (clock.time * 1000) / speed,
        "ocean",
        true,
        speed,
      );
    return () => soundEngine.syncWithPhase(null);
  }, [play, sound, phase, mode, speed, index, restart, duration]);
  return (
    <div className="relative h-[100dvh] overflow-hidden bg-midnight text-pearl">
      <FlightScene3D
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
        preview={preview}
        disableShake={accessibility.disableCameraShake}
        reducedMotion={accessibility.reducedMotion}
        reducedFlashing={accessibility.reducedFlashing}
        reducedCrashIntensity={accessibility.reducedCrashIntensity}
      />
      {mode === "results" && (
        <div className="absolute inset-0 z-20 pt-5 pb-40 overflow-y-auto">
          <ResultRevealOverlay
            room={{
              ...room,
              revealedFlightDurationSec: duration,
              cosmetics: { ...room.cosmetics, crashEnvironment: "ocean" },
            }}
            myPlayerId="0"
            practice
            onPlayAgain={() => choose(0)}
          />
        </div>
      )}
      <div
        hidden
        ref={hud}
        className="absolute top-6 inset-x-0 mx-auto w-fit px-5 py-2 hud-panel text-crimson tracking-widest rounded-lg"
      >
        MAYDAY
      </div>
      {!clean && caption && (
        <p className="absolute bottom-44 inset-x-0 mx-auto w-fit hud-panel p-2">{caption}</p>
      )}
      <div
        hidden={clean}
        className="absolute max-h-[46dvh] overflow-y-auto bottom-3 inset-x-3 z-50 mx-auto max-w-4xl hud-panel p-3 rounded-2xl text-xs"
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
              if (!play && position.current >= end) seek(start, true);
              setPlay(!play);
            }}
          >
            {play ? "Pause" : "Play"}
          </button>
          <button
            onClick={() => {
              seek(start, true);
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
          <select aria-label="Speed" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
            {[0.25, 0.5, 1].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
          <select
            aria-label="Cruise seconds"
            value={duration}
            onChange={(e) => setDuration(+e.target.value)}
          >
            {[15, 16, 17, 18, 19, 20].map((v) => (
              <option key={v} value={v}>
                {v}s cruise
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              clock.orbit = true;
              clock.focus = "";
              setCamera("auto");
              setIndex(4);
              setPlay(false);
              seek(Math.min(duration, clock.time), true);
            }}
          >
            Free camera
          </button>
          <output ref={meters} className="font-mono text-lavender" />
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
              seek(+e.target.value, true);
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
