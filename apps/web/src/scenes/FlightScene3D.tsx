import { Component, memo, useLayoutEffect, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { CRASH_DURATION_MS, TAKEOFF_DURATION_MS } from "@flight404/game-types";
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
import { Plume, WindowTrim } from "./Effects";
import { AircraftExterior, AeroWing } from "../aircraft/AircraftExterior";
import { CabinInterior, seatColumn, seatRow, FlightDeck } from "../aircraft/CabinInterior";
import { Atmosphere, AirportEnvironment, CloudLayer, CrashTerrain, SkyMoodConfig } from "./Environments";

interface SceneProps {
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

function DirectorRig(props: SceneProps) {
  const {
    mode,
    phaseStartedAt,
    cameraMode,
    crashEnvironment,
    timeOfDay,
    disableShake,
    reducedMotion,
    reducedCrashIntensity,
    capacity,
    passengers,
    myPlayerId,
    graphicsPreset,
    phase,
  } = props;
  const jetRef = useRef<THREE.Group>(null);
  const ground = useRef<THREE.Group>(null);
  const { size, camera } = useThree();
  const aspect = size.width / size.height;
  const narrow = aspect <= 1.2 || size.width <= 760;
  const emergency = mode === "mayday" || mode === "crash";
  const mood = SkyMoodConfig(timeOfDay);
  const overview = mode === "cabin" || mode === "results";
  const cruising = mode === "inflight";
  const interior = cruising && (cameraMode === "firstPerson" || cameraMode === "cabin");
  const windowView = cruising && cameraMode === "window";
  const cockpit = cruising && cameraMode === "cockpit";
  const low = graphicsPreset === "LOW";
  const rows = Math.ceil(capacity / 6);
  const seat = passengers.find((p) => p.id === myPlayerId)?.currentSeat ?? "1C";
  const seatX = seatColumn(seat);
  const seatZ = seatRow(parseInt(seat), rows);
  const water = crashEnvironment === "ocean";
  const surface = crashEnvironment === "island" ? -25 : -28;
  const impactStart = useRef(0);
  const approachMs = CRASH_DURATION_MS - 1600;
  const pan = useRef(0);
  const crashStart =
    phase === "WINNER_RANDOMNESS_PENDING"
      ? impactStart.current || phaseStartedAt - CRASH_DURATION_MS
      : phaseStartedAt;
  if (phase === "CRASH") impactStart.current = phaseStartedAt;
  const progress = () => Math.max(0, Math.min(1, (Date.now() - phaseStartedAt) / TAKEOFF_DURATION_MS));

  useLayoutEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = interior ? 76 : 48;
    cam.setViewOffset(
      size.width,
      size.height,
      mode === "hero" && !narrow ? -0.19 * size.width : 0,
      (mode === "hero" ? (narrow ? 0.16 : 0.01) : mode === "airport" ? 0.07 : overview ? -0.05 : 0) *
        size.height,
      size.width,
      size.height,
    );
    cam.updateProjectionMatrix();
  }, [camera, mode, size, narrow, interior]);

  useFrame(({ clock, pointer }, dt) => {
    const t = reducedMotion ? 0 : clock.elapsedTime;
    const jet = jetRef.current;
    const fit = Math.max(1, 1.25 / aspect);
    if (mode === "hero" && jet) {
      jet.position.y = Math.sin(t * 0.38) * 0.19;
      jet.rotation.set(-0.045, 0, -0.13 + Math.sin(t * 0.28) * 0.055);
      const radius = narrow ? Math.max(24, 24 / aspect) : Math.max(25, 46 / aspect);
      const angle = 0.67 + Math.sin(t * 0.1) * 0.12;
      camera.position.set(
        Math.sin(angle) * radius,
        radius * (0.14 + 0.03 * Math.cos(t * 0.23)),
        Math.cos(angle) * radius,
      );
      camera.lookAt(0, 0, 0);
    } else if (mode === "airport") {
      pan.current = THREE.MathUtils.damp(pan.current, reducedMotion ? 0 : pointer.x, 3, dt);
      camera.position.set(1.55 * Math.sin(t * 0.15) + pan.current * 2, 3.25, 13.5);
      camera.lookAt(pan.current * 1.35, 2.4, -4);
    } else if (overview) {
      const distance = Math.max((rows * 1.45 + 2) * 1.55, 10 / aspect, 11);
      camera.position.set(0, distance, distance * 0.27);
      camera.lookAt(0, 0.7, 0);
    } else if (interior) {
      if (cameraMode === "firstPerson") {
        camera.position.set(seatX, 1.43, seatZ);
        camera.lookAt(seatX * 0.24, 1.32, seatZ - 2.5);
      } else {
        camera.position.set(0, 1.85, rows * 0.725 + 0.72);
        camera.lookAt(0.22 * Math.sin(t * 0.3), 1.15, -rows * 0.725);
      }
    } else if (windowView) {
      const side = seatX < 0 ? 1 : -1;
      camera.position.set(side * 1.1, 0.58, 2.9);
      camera.lookAt(side * 7, -0.32, -0.8);
    } else if (cockpit) {
      camera.position.set(0, 0.5, 0);
      camera.lookAt(0, -0.38, 6);
    } else if (mode === "takeoff" && jet) {
      const p = progress();
      const lift = Math.max(0, p - 0.64);
      const y = lift * lift * 112 + 0.2 * THREE.MathUtils.smoothstep(p, 0.57, 0.8);
      jet.position.set(0, y, 0);
      jet.rotation.set(-0.205 * THREE.MathUtils.smoothstep(p, 0.57, 0.8), 0, -lift * 0.16);
      if (ground.current) ground.current.position.z = -150 * p * p;
      const angle = reducedMotion ? 1.8 : 1.14 + 1.44 * p;
      camera.position.set(22 * Math.sin(angle) * fit, y + 3.8 - 3 * p, 22 * Math.cos(angle) * fit);
      camera.lookAt(0, y + 0.23, 0);
    } else if ((cruising || mode === "mayday") && jet) {
      const trouble = emergency && !reducedMotion;
      jet.position.set(0, Math.sin(t * 0.68) * 0.24, 0);
      jet.rotation.set(
        trouble ? 0.13 + Math.sin(t * 4) * 0.06 : 0.018 * Math.sin(t * 0.55),
        0,
        trouble ? 0.22 + 0.14 * Math.sin(t * 3) : Math.sin(t * 0.33) * 0.095,
      );
      if (cameraMode === "wing" && !emergency) camera.position.set(-16 * fit, 3.2, -5 * fit);
      else if (cameraMode === "chase" || emergency) camera.position.set(3 * fit, 5, -23 * fit);
      else {
        const angle = 2.65 + Math.sin(t * 0.16) * 1.73;
        camera.position.set(
          23 * fit * Math.sin(angle),
          4 + Math.sin(t * 0.25) * 2,
          23 * fit * Math.cos(angle),
        );
      }
      if (trouble && !disableShake) camera.position.y += Math.sin(t * 24) * 0.14;
      camera.lookAt(0, 0, 0);
    } else if (mode === "crash" && jet) {
      const p = THREE.MathUtils.clamp((Date.now() - crashStart) / approachMs, 0, 1);
      const after = THREE.MathUtils.clamp((Date.now() - crashStart - approachMs) / 1600, 0, 1);
      const scale = reducedMotion || reducedCrashIntensity ? 0.35 : 1;
      const y = surface + 1.9 + 35 * (1 - p * p) - after * (water ? 2.6 : 0.59);
      const z = 30 * p + 6 * (2 * after - after * after);
      const flare = 1 - THREE.MathUtils.smoothstep(p, 0.72, 1);
      jet.position.set(0, y, z);
      jet.rotation.set(scale * (0.11 + 0.54 * p * flare - 0.1 * after), 0, scale * (0.12 + 0.48 * p * flare));
      const shake =
        disableShake || reducedMotion
          ? 0
          : Math.sin(t * 31) * 0.42 * scale * Math.exp(-8 * after) * Number(p === 1);
      camera.position.set(21 * fit, y + 6 + shake, z - 13 * fit - after * 6);
      camera.lookAt(0, y, z);
    }
  });
  return (
    <>
      <color attach="background" args={[mood.bg]} />
      <fog attach="fog" args={[mood.fog, 60, 185]} />
      {!overview && <Atmosphere time={timeOfDay} still={reducedMotion} />}
      <hemisphereLight args={["#e4efff", "#968199", overview || interior ? 2 : 1.35]} />
      <directionalLight
        position={[-12, 13, -20]}
        intensity={mood.sunIntensity * 1.65}
        color={mood.sunColor}
        castShadow={!low && mode !== "hero"}
        shadow-camera-left={-15}
        shadow-camera-right={15}
        shadow-camera-bottom={-15}
        shadow-camera-top={15}
        shadow-normalBias={0.027}
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[12, 8, 12]} color="#d6eaff" intensity={1.32} />
      {!low && (
        <Environment resolution={64} frames={1}>
          <Lightformer
            intensity={2.4}
            position={[0, 8, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[30, 16, 1]}
            color="#eaf6ff"
          />
          <Lightformer intensity={3} position={[0, 0, -10]} scale={[34, 4, 1]} color="#ffc08d" />
        </Environment>
      )}
      {mode === "airport" && props.lounge ? (
        <AirportLounge3D {...props.lounge} myPlayerId={myPlayerId} still={reducedMotion} />
      ) : overview || interior ? (
        <CabinInterior
          {...props}
          revealMode={mode === "results"}
          enclosed={interior}
          pov={interior && cameraMode === "firstPerson"}
        />
      ) : windowView ? (
        <>
          <AeroWing side={seatX < 0 ? 1 : -1} passenger />
          <WindowTrim />
        </>
      ) : cockpit ? (
        <FlightDeck />
      ) : (
        <group ref={jetRef}>
          <AircraftExterior
            takeoffStart={mode === "takeoff" ? phaseStartedAt : undefined}
            engineRpm={reducedMotion ? 0 : 1}
            emergency={emergency}
            landingLights={mode === "takeoff"}
          />
          {emergency && (
            <group position={[-3.32, -1.1, 0.7]}>
              <Plume start={phaseStartedAt} still={reducedMotion} />
            </group>
          )}
        </group>
      )}
      {mode === "takeoff" && (
        <group ref={ground}>
          <AirportEnvironment />
        </group>
      )}
      {mode === "crash" && (
        <>
          <CrashTerrain environment={crashEnvironment} still={reducedMotion} />
          {!reducedCrashIntensity && (
            <group position={[0, surface, 31]}>
              <Plume impact water={water} start={crashStart + approachMs} still={reducedMotion} />
            </group>
          )}
        </>
      )}
      {(mode === "hero" || cruising || mode === "mayday") && (
        <CloudLayer
          count={low ? 12 : 28}
          speed={reducedMotion ? 0 : mode === "hero" ? 3 : 12}
          tint={mood.cloudTint}
        />
      )}
      {graphicsPreset === "HIGH" && !reducedMotion && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={1.15} intensity={0.23} />
          <Vignette eskil={false} offset={0.28} darkness={0.32} />
        </EffectComposer>
      )}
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
    props.graphicsPreset === "LOW" ? [0.75, 1] : props.graphicsPreset === "MEDIUM" ? [1, 1.25] : [1, 1.6];

  return (
    <SceneErrorBoundary
      onFail={props.onWebglError}
      fallback={
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[#080F1E] to-[#14243D] text-slate-300 text-sm p-6 text-center">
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
          near: 0.035,
          far: 1900,
          position: props.mode === "cabin" || props.mode === "results" ? [0, 12, 14] : [14, 5, 15],
        }}
        gl={{ antialias: props.graphicsPreset !== "LOW", powerPreference: "high-performance" }}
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
