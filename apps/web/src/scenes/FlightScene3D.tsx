import { Component, memo, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { Optics } from "./Optics";
import { useDirector } from "./Director";
import { Atmosphere, Crossing } from "./Atmosphere";
import { Storm } from "./Storm";

import type { Frame } from "./timeline";
import palette from "../palette.json";
import type {
  CameraMode,
  RoomStateSnapshot,
  CrashEnvironment,
  GamePhase,
  GraphicsPreset,
  RoomPassenger,
  TimeOfDay,
} from "@flight404/game-types";
import * as THREE from "three";
import { AirportLounge3D } from "../aircraft/AirportLounge3D";
import { Dust, WindowTrim } from "./Effects";
import { AircraftExterior, AeroWing } from "../aircraft/AircraftExterior";
import { CabinInterior, FlightDeck } from "../aircraft/CabinInterior";
import { AirportEnvironment, CrashTerrain } from "./Environments";

export interface SceneProps {
  preview?: { time: number; orbit: boolean; angle: number; height: number; zoom: number };
  reducedFlashing?: boolean;
  lounge?: RoomStateSnapshot;
  mode: "hero" | "airport" | "cabin" | "takeoff" | "inflight" | "mayday" | "crash" | "results";
  phase: GamePhase;
  phaseStartedAt: number;
  capacity: 12 | 24 | 36 | 60 | 100;
  passengers: RoomPassenger[];
  myPlayerId?: string;
  selectedSeat: string | null;
  winningSeats: string[];
  cameraMode: CameraMode;
  graphicsPreset: GraphicsPreset;
  crashEnvironment: CrashEnvironment;
  timeOfDay: TimeOfDay;
  disableShake: boolean;
  reducedMotion: boolean;
  reducedCrashIntensity: boolean;
  onSelectSeat?: (seat: string) => void;
  onWebglError?: () => void;
}

function Lighting({ frame: s, props }: { frame: Frame; props: SceneProps }) {
  const high = props.graphicsPreset === "HIGH",
    low = props.graphicsPreset === "LOW";
  const sun = useRef<THREE.DirectionalLight>(null),
    fill = useRef<THREE.HemisphereLight>(null);
  const scene = useThree((s) => s.scene);
  const airport = props.mode === "airport" || props.mode === "takeoff",
    indoor = props.mode === "cabin" || props.mode === "results";
  const night = props.timeOfDay === "night" && !airport && !indoor;
  const colors = useMemo(
    () => [
      new THREE.Color(night ? "#d6c2ff" : "#ffcb9b"),
      new THREE.Color("#b7a1ff"),
      new THREE.Color("#e8d6ff"),
      new THREE.Color("#a87fe4"),
      new THREE.Color("#e7bbce"),
      new THREE.Color("#523471"),
    ],
    [night],
  );
  useFrame(() => {
    const key = sun.current!,
      hemi = fill.current!,
      fog = scene.fog as THREE.Fog;
    key.color.lerpColors(colors[0], colors[1], s.storm);
    const cloudShadow =
      s.still || indoor ? 1 : 0.88 + 0.12 * Math.cos(s.travel * 0.062 + Math.sin(s.travel * 0.17));
    key.intensity =
      cloudShadow * (night ? 1.48 : 3.24) * (1 - 0.63 * s.storm - 0.38 * s.veil) + s.flash * 1.45;
    hemi.color.lerpColors(colors[2], colors[3], s.storm);
    hemi.intensity = (indoor ? 2.4 : night ? 1.24 : 1.74) + s.flash;
    scene.environmentIntensity = 0.92 - 0.48 * s.storm + 0.72 * s.flash;
    if (fog) {
      fog.color.lerpColors(colors[4], colors[5], s.storm);
      fog.near = airport ? 30 - 20 * s.veil : 50 - 21 * s.storm - 24 * s.veil;
      fog.far = airport ? 141 - 95 * s.veil : 220 - 108 * s.storm - 48 * s.veil;
    }
  });
  const shadow = high ? 2048 : 1024;
  return (
    <>
      <color attach="background" args={[palette.deep]} />
      <fog attach="fog" args={["#d29ace", 50, 210]} />
      <hemisphereLight ref={fill} args={["#e8d6ff", "#b68485", 1.8]} />
      <directionalLight
        ref={sun}
        position={[-12, airport ? 8 : 15, -19]}
        castShadow={!low && props.mode !== "hero" && props.mode !== "crash"}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-normalBias={0.022}
        shadow-bias={-0.00012}
        shadow-mapSize={[shadow, shadow]}
      />
      <directionalLight position={[12, 6, 14]} color="#e6ddff" intensity={1.38} />
      {!low && (
        <Environment resolution={high ? 128 : 64} frames={1}>
          <Lightformer
            intensity={2}
            position={[0, 8, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[30, 16, 1]}
            color="#ffedfd"
          />
          <Lightformer intensity={3.4} position={[0, 0, -10]} scale={[34, 3, 1]} color="#ffc28f" />
          <Lightformer
            intensity={1.8}
            position={[9, 1, 0]}
            rotation={[0, Math.PI / 2, 0]}
            scale={[30, 5, 1]}
            color={palette.lavender}
          />
        </Environment>
      )}
    </>
  );
}

function StrikeLight({ frame, active }: { frame: Frame; active: boolean }) {
  const ref = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const second = frame.seconds > 2.75;
    const light = ref.current!;
    light.position.set(second ? -4 : 0, second ? 1.18 : 2.42, second ? -0.25 : 2.86);
    light.intensity = active ? frame.flash * (second ? 162 : 93) : 0;
  });
  return <pointLight ref={ref} color={palette.flash} distance={14} decay={1.85} />;
}
function AdaptiveResolution({ quality }: { quality: GraphicsPreset }) {
  const { gl, setDpr } = useThree();
  const stats = useRef({ frames: 0, sum: 0 });
  useFrame((_, dt) => {
    const v = stats.current;
    if (dt > 0.22 || document.hidden) return;
    v.sum += dt;
    v.frames++;
    if (v.sum < 2.6) return;
    const fps = v.frames / v.sum,
      ratio = gl.getPixelRatio();
    const cap = Math.min(devicePixelRatio, quality === "HIGH" ? 1.65 : quality === "MEDIUM" ? 1.32 : 1);
    const mobile = matchMedia("(pointer:coarse)").matches;
    const next = THREE.MathUtils.clamp(
      ratio + (fps < (mobile ? 26 : 45) ? -0.12 : fps > (mobile ? 37 : 58) ? 0.05 : 0),
      Math.min(0.85, cap),
      cap,
    );
    if (Math.abs(next - ratio) > 0.02) setDpr(next);
    v.sum = 0;
    v.frames = 0;
  });
  return null;
}
function DirectorRig(props: SceneProps) {
  const {
    mode,
    cameraMode,
    graphicsPreset: quality,
    crashEnvironment: environment,
    timeOfDay: time,
    myPlayerId,
    reducedMotion,
  } = props;
  const { jet, ground, cutaway, world, windowRig, state: frame, surface } = useDirector(props);
  const { gl, scene, camera } = useThree();
  const cruising = mode === "inflight",
    airport = mode === "airport",
    crash = mode === "crash",
    mayday = mode === "mayday",
    takeoff = mode === "takeoff";
  const overview = mode === "cabin" || mode === "results",
    interior = cruising && (cameraMode === "firstPerson" || cameraMode === "cabin");
  const windowView = cruising && cameraMode === "window",
    cockpit = cruising && cameraMode === "cockpit";
  const high = quality === "HIGH";
  const seed = useMemo(
    () =>
      Array.from(props.lounge?.flightId ?? "404").reduce(
        (s, c) => (Math.imul(s, 31) + c.charCodeAt(0)) | 0,
        404,
      ),
    [props.lounge?.flightId],
  );
  const seat = props.passengers.find((p) => p.id === myPlayerId)?.currentSeat ?? "1C";
  const warm = cruising || mayday || crash;
  useEffect(() => {
    if (!cruising) return;
    // Compile hidden storm and impact geometry while the normal flight is playing.
    const id = window.setTimeout(() => {
      // Avoid compileAsync polling disposed materials when a preview switches sets.
      gl.compile(scene, camera);
    }, 750);
    return () => clearTimeout(id);
  }, [cruising, gl, scene, camera, quality]);
  return (
    <>
      <AdaptiveResolution quality={quality} />
      <Lighting frame={frame} props={props} />
      {!overview && <Atmosphere {...{ time, quality, frame }} airport={airport || takeoff} />}
      <group ref={world}>
        {airport && props.lounge ? (
          <AirportLounge3D {...props.lounge} {...{ frame, high, myPlayerId }} />
        ) : overview || interior ? (
          <CabinInterior
            {...props}
            revealMode={mode === "results"}
            enclosed={interior}
            pov={interior && cameraMode === "firstPerson"}
          />
        ) : windowView || (cruising && cameraMode === "auto") ? (
          <group ref={windowRig} visible={false}>
            <AeroWing side={"ABC".includes(seat.slice(-1)) ? 1 : -1} passenger frame={frame} />
            <WindowTrim />
          </group>
        ) : cockpit ? (
          <FlightDeck />
        ) : null}
        {!overview && !airport && (
          <group ref={jet} visible={!interior && !windowView && !cockpit}>
            <AircraftExterior
              frame={frame}
              high={high}
              engineRpm={reducedMotion ? 0 : 1}
              landingLights={takeoff}
            />
            {warm && <StrikeLight frame={frame} active={mayday} />}
            {warm && (
              <group visible={mayday}>
                <Storm {...{ frame, quality, seed }} crash={false} />
              </group>
            )}
            {warm && (
              <group visible={crash}>
                <Storm {...{ frame, quality, seed }} crash />
              </group>
            )}
          </group>
        )}
        {(takeoff || crash) && <Crossing frame={frame} crash={crash} />}
        {takeoff && (
          <group ref={ground}>
            <AirportEnvironment frame={frame} />
          </group>
        )}
        {warm && (
          <group visible={crash}>
            <CrashTerrain {...{ environment, frame, quality, time }} />
            {environment !== "ocean" && (
              <group position={[0, surface, 30]}>
                <Dust frame={frame} />
              </group>
            )}
          </group>
        )}
      </group>
      {(cruising || mayday) && (
        <group ref={cutaway} visible={false}>
          <CabinInterior {...props} enclosed reaction={frame} />
        </group>
      )}
      {high && <Optics frame={frame} engine={cameraMode === "engine"} />}
    </>
  );
}

class SceneErrorBoundary extends Component<
  { onFail?: () => void; fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  componentDidCatch() {
    this.props.onFail?.();
  }
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export const FlightScene3D = memo(function FlightScene3D(props: SceneProps) {
  const dpr: [number, number] =
    props.graphicsPreset === "LOW" ? [0.85, 1] : props.graphicsPreset === "MEDIUM" ? [1, 1.25] : [1, 1.6];

  return (
    <SceneErrorBoundary
      onFail={props.onWebglError}
      fallback={
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-midnight to-deep text-slate-300 text-sm p-6 text-center">
          3D rendering unavailable on this device. Multiplayer gameplay, seat exchanges, and Pyth Entropy
          verification remain fully functional.
        </div>
      }
    >
      <Canvas
        shadows={props.graphicsPreset !== "LOW"}
        dpr={dpr}
        camera={{
          fov: 48,
          near: 0.06,
          far: 1900,
          position: props.mode === "cabin" || props.mode === "results" ? [0, 12, 14] : [14, 5, 15],
        }}
        gl={{
          antialias: props.graphicsPreset !== "HIGH",
          toneMapping: THREE.ACESFilmicToneMapping,
          powerPreference: "high-performance",
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", () => {
            if (gl.domElement.isConnected) props.onWebglError?.();
          });
        }}
      >
        <DirectorRig {...props} />
      </Canvas>
    </SceneErrorBoundary>
  );
});
