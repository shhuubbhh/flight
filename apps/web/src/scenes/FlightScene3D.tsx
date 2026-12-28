import { Component, memo, useState, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, addAfterEffect, useFrame, useThree } from "@react-three/fiber";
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
  inspect?: boolean;
  preview?: {
    at?: (mode: SceneProps["mode"]) => number;
    duration?: number;
    focus?: string;
    revision?: number;
    paused?: boolean;
    stats?: (fps: number, calls: number) => void;
    time: number;
    orbit: boolean;
    angle: number;
    height: number;
    zoom: number;
  };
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
  const night = props.timeOfDay === "night" && !indoor;
  const colors = useMemo(
    () => [
      new THREE.Color("#ffcb9b"),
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
    key.position.y = 15 - 7 * s.airport;
    key.intensity =
      cloudShadow * (night ? 1.48 + 1.76 * s.airport : 3.24) * (1 - 0.63 * s.storm - 0.38 * s.veil) +
      s.flash * 0.21;
    hemi.color.lerpColors(colors[2], colors[3], s.storm);
    hemi.intensity = (indoor ? 2.4 : night ? 1.24 + 0.5 * s.airport : 1.74) + s.flash * 0.14;
    scene.environmentIntensity = 0.72 - 0.37 * s.storm + 0.19 * s.flash;
    if (fog) {
      fog.color.lerpColors(colors[4], colors[5], s.storm);
      fog.near = 54 - 20 * s.airport - 19 * s.storm - 23 * s.veil;
      fog.far = 220 - 79 * s.airport - 100 * s.storm - 50 * s.veil;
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
        castShadow={!low && props.mode !== "hero"}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-normalBias={0.022}
        shadow-bias={-0.00012}
        shadow-mapSize={[shadow, shadow]}
      />
      <directionalLight position={[12, 6, 14]} color="#e6ddff" intensity={1.04} />
      <directionalLight position={[-17, 2, 7]} color="#fff2ee" intensity={0.92} />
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

function StrikeLight({
  frame,
  active,
  jet,
}: {
  frame: Frame;
  active: boolean;
  jet: React.RefObject<THREE.Group>;
}) {
  const ref = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const second = frame.seconds > 2.75;
    const light = ref.current!;
    light.position.set(second ? -4 : 0, second ? 0.66 : 1.95, second ? -0.25 : 2.86);
    if (jet.current) light.position.applyQuaternion(jet.current.quaternion).add(jet.current.position);
    light.intensity = active ? frame.flash * (second ? 54 : 37) : 0;
  });
  return <pointLight ref={ref} color={palette.flash} distance={14} decay={1.85} />;
}
function AdaptiveResolution({
  quality,
  preview,
}: {
  quality: GraphicsPreset;
  preview?: SceneProps["preview"];
}) {
  const { gl, setDpr } = useThree();
  useLayoutEffect(() => {
    if (!preview) return;
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
    };
  }, [gl, preview]);
  const meter = useRef({ total: 0, n: 0 });
  useFrame((_, dt) => {
    if (!preview?.stats) return;
    const calls = gl.info.render.calls;
    gl.info.reset();
    const m = meter.current;
    m.total += dt;
    m.n++;
    if (m.total >= 0.5) {
      preview.stats(m.n / m.total, calls);
      m.total = m.n = 0;
    }
  });
  const stats = useRef({ frames: 0, sum: 0 });
  useFrame((_, dt) => {
    const v = stats.current;
    if (dt > 0.35 || document.hidden) return;
    v.sum += dt;
    v.frames++;
    if (v.sum < 2.6) return;
    const fps = v.frames / v.sum,
      ratio = gl.getPixelRatio();
    const cap = Math.min(devicePixelRatio, quality === "HIGH" ? 1.65 : quality === "MEDIUM" ? 1.32 : 1);
    const mobile = matchMedia("(pointer:coarse)").matches;
    const next = THREE.MathUtils.clamp(
      ratio + (fps < (mobile ? 26 : 45) ? -0.12 : fps > (mobile ? 37 : 64) ? 0.05 : 0),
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
  const { jet, ground, state: frame, surface } = useDirector(props);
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
  const atGate = airport && !props.inspect && !!props.lounge;
  // Defer disposal until leaving the room. Releasing the large GPU pools
  // while the result overlay is appearing can block the reveal.
  const warm = mode !== "hero";
  // ANGLE can defer linking, VAO creation and buffer uploads until a real draw.
  // Exercise the hidden sets once under a single pixel before the regular frame.
  // Hold the same materials through departure and results.
  const warmed = useRef("");
  const ready = useRef(false);
  useFrame(() => {
    if (!warm || mode === "results" || warmed.current === quality) return;
    // Let the environment and shadow maps initialize before warming PBR variants.
    if (!ready.current) {
      ready.current = true;
      return;
    }
    warmed.current = quality;
    const hidden: THREE.Object3D[] = [];
    const culled: THREE.Object3D[] = [];
    const rect = gl.getScissor(new THREE.Vector4());
    const test = gl.getScissorTest();
    const shadows = gl.shadowMap.autoUpdate;
    try {
      scene.traverse((obj) => {
        if (!obj.visible) {
          hidden.push(obj);
          obj.visible = true;
        }
        if (obj.frustumCulled) {
          culled.push(obj);
          obj.frustumCulled = false;
        }
      });
      gl.compile(scene, camera);
      gl.shadowMap.autoUpdate = false;
      gl.setScissor(0, 0, 1, 1);
      gl.setScissorTest(true);
      gl.render(scene, camera);
    } finally {
      gl.setScissor(rect);
      gl.setScissorTest(test);
      gl.shadowMap.autoUpdate = shadows;
      hidden.forEach((obj) => (obj.visible = false));
      culled.forEach((obj) => (obj.frustumCulled = true));
    }
  }, -1);
  return (
    <>
      <AdaptiveResolution quality={quality} preview={props.preview} />
      {/* The lounge already has a moving point light. Keep the shader light count constant. */}
      {mode !== "hero" && !atGate && <StrikeLight jet={jet} frame={frame} active={mayday} />}
      <Lighting frame={frame} props={props} />
      <group visible={!overview}>
        <Atmosphere {...{ time, quality, frame }} airport={airport || takeoff} />
      </group>
      <group>
        {airport && !props.inspect && props.lounge ? (
          <AirportLounge3D {...props.lounge} {...{ frame, high, myPlayerId }} />
        ) : null}
        {mode !== "hero" && (
          <group visible={overview || interior}>
            <CabinInterior
              active={overview || interior}
              {...props}
              revealMode={mode === "results"}
              enclosed={interior}
              pov={interior && cameraMode === "firstPerson"}
            />
          </group>
        )}
        {windowView ? (
          <group>
            <AeroWing side={"ABC".includes(seat.slice(-1)) ? 1 : -1} passenger frame={frame} />
            <WindowTrim />
          </group>
        ) : cockpit ? (
          <FlightDeck />
        ) : null}
        <group
          ref={jet}
          visible={!overview && (!airport || !!props.inspect) && !interior && !windowView && !cockpit}
        >
          <AircraftExterior
            frame={frame}
            high={high}
            engineRpm={reducedMotion ? 0 : 1}
            gearExtended={airport ? 1 : 0}
            landingLights={takeoff || airport}
          />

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
        {warm && <Crossing frame={frame} crash={crash} />}
        {warm && (
          <group ref={ground} visible={takeoff || !!(airport && props.inspect)}>
            <AirportEnvironment frame={frame} inspection={airport && !!props.inspect} />
          </group>
        )}
        {warm && (
          <group visible={crash || (mayday && environment === "ocean")}>
            <CrashTerrain {...{ environment, frame, quality, time }} />
            {environment !== "ocean" && (
              <group position={[0, surface, 30]}>
                <Dust frame={frame} />
              </group>
            )}
          </group>
        )}
      </group>
      {high && <Optics frame={frame} engine={cameraMode === "engine"} />}
    </>
  );
}

// The overlook, cockpit and lounge use different physical sets. Capture only
// the outgoing frame on a set change, then dissolve it over the live renderer.
// Exterior phases never take this branch or replace the camera.
function ShotBridge(props: SceneProps) {
  const gl = useThree((s) => s.gl);
  const interior =
    props.mode === "inflight" && ["window", "firstPerson", "cockpit", "cabin"].includes(props.cameraMode);
  const set = interior
    ? "inside-" + props.cameraMode
    : props.mode === "airport" && !props.inspect
      ? "gate"
      : props.mode === "results" || props.mode === "cabin"
        ? props.mode
        : "outside";
  const [active, setActive] = useState(set);
  const last = useRef(props);
  const revision = useRef(props.preview?.revision);
  const dissolve =
    active !== set &&
    !props.reducedMotion &&
    !props.preview?.paused &&
    revision.current === props.preview?.revision;
  useLayoutEffect(() => {
    if (!dissolve) {
      last.current = props;
      revision.current = props.preview?.revision;
      if (active !== set) setActive(set);
      return;
    }
    const off = addAfterEffect(() => {
      off();
      const src = gl.domElement,
        canvas = document.createElement("canvas");
      canvas.width = src.width;
      canvas.height = src.height;
      canvas.getContext("2d")?.drawImage(src, 0, 0);
      Object.assign(canvas.style, {
        position: "absolute",
        inset: "0",
        width: "100%",
        height: "100%",
        pointerEvents: "none",
      });
      src.parentElement?.appendChild(canvas);
      setActive(set);
      const transition = canvas.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 570,
        easing: "ease-in-out",
        fill: "forwards",
      });
      transition.onfinish = () => canvas.remove();
    });
    return off;
  }, [set, props, gl, dissolve, active]);
  return <DirectorRig {...(dissolve ? last.current : props)} />;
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
          position: [14, 5, 15],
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
        <ShotBridge {...props} />
      </Canvas>
    </SceneErrorBoundary>
  );
});
