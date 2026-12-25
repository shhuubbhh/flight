import { Component, useEffect, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import type {
  CameraMode,
  CrashEnvironment,
  GamePhase,
  GraphicsPreset,
  RoomPassenger,
  TimeOfDay,
} from "@flight404/game-types";
import * as THREE from "three";
import { AircraftExterior } from "../aircraft/AircraftExterior";
import { CabinInterior } from "../aircraft/CabinInterior";
import { AirportEnvironment, CloudLayer, CrashTerrain, SkyMoodConfig } from "./Environments";

interface SceneProps {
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

function DirectorRig({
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
  selectedSeat,
  winningSeats,
  onSelectSeat,
  graphicsPreset,
}: Omit<SceneProps, "phase" | "onWebglError">) {
  const jetRef = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const targetPos = useRef(new THREE.Vector3(14, 5, 16));
  const targetLook = useRef(new THREE.Vector3(0, 0, 0));

  const isEmergency = mode === "mayday" || mode === "crash";
  const mood = SkyMoodConfig(timeOfDay, isEmergency);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const elapsedPhase = Math.max(0, (Date.now() - phaseStartedAt) / 1000);
    const jet = jetRef.current;

    if (mode === "hero") {
      if (jet) {
        jet.position.set(0, Math.sin(t * 0.7) * 0.45, 0);
        jet.rotation.set(Math.sin(t * 0.5) * 0.03, -0.35, Math.sin(t * 0.4) * 0.07);
      }
      targetPos.current.set(Math.sin(t * 0.14) * 4 + 13.5, 4.2 + Math.cos(t * 0.2) * 0.8, 12.5);
      targetLook.current.set(0, 0, 0.5);
      camera.position.lerp(targetPos.current, Math.min(1, delta * 2));
      camera.lookAt(targetLook.current);
      return;
    }

    if (mode === "airport") {
      if (jet) {
        jet.position.set(0, -0.1, 0);
        jet.rotation.set(0, 0.18, 0);
      }
      targetPos.current.set(17, 6.2, 18);
      targetLook.current.set(-2, 0.5, 0);
      camera.position.lerp(targetPos.current, Math.min(1, delta * 2.2));
      camera.lookAt(targetLook.current);
      return;
    }

    if (mode === "cabin" || mode === "results") {
      // OrbitControls handles manual pan/zoom/inspect inside cabin
      return;
    }

    if (mode === "takeoff" && jet) {
      // 10s scripted takeoff: 0-2.5 pushback/lineup, 2.5-6.5 roll, 6.5-10 rotate & climb
      const p = Math.min(1, elapsedPhase / 10);
      let z = 0;
      let y = -0.1;
      let pitch = 0;
      let roll = 0;
      if (p < 0.3) {
        z = p * 25;
      } else if (p < 0.65) {
        const a = (p - 0.3) / 0.35;
        z = 7.5 + a * a * 68;
      } else {
        const c = (p - 0.65) / 0.35;
        z = 75.5 + c * 62;
        y = -0.1 + c * c * 28;
        pitch = -0.24 * Math.sin(c * Math.PI * 0.7);
        roll = Math.sin(c * Math.PI) * 0.08;
      }
      jet.position.set(0, y, z);
      jet.rotation.set(pitch, 0, roll);
      targetPos.current.set(18 - p * 4, y + 4.5 + p * 2, z - 12 + p * 5);
      targetLook.current.set(0, y + 1, z + 5);
      camera.position.lerp(targetPos.current, Math.min(1, delta * 3.5));
      camera.lookAt(targetLook.current);
      return;
    }

    if ((mode === "inflight" || mode === "mayday") && jet) {
      const turb = mode === "mayday" && !reducedMotion ? 1 : 0;
      const roll =
        Math.sin(t * 0.35) * 0.06 + turb * Math.sin(t * 7.5) * 0.24;
      const pitch =
        Math.sin(t * 0.45) * 0.03 + turb * Math.cos(t * 6.2) * 0.12;
      jet.position.set(
        turb * Math.sin(t * 9.5) * 0.9,
        Math.sin(t * 0.65) * 0.5 + turb * Math.cos(t * 8.1) * 0.7,
        0
      );
      jet.rotation.set(pitch, 0, roll);

      // 7 cinematic camera modes
      const effectiveMode: CameraMode =
        cameraMode === "auto"
          ? (["chase", "wing", "window", "chase", "cockpit"][Math.floor(t / 7) % 5] as CameraMode)
          : cameraMode;

      switch (effectiveMode) {
        case "chase":
          targetPos.current.set(0, 4.5, -20);
          targetLook.current.set(0, 0.5, 4);
          break;
        case "wing":
          targetPos.current.set(-12.5, 2.2, -3.5);
          targetLook.current.set(2, 0.2, 1.5);
          break;
        case "window":
          targetPos.current.set(2.2, 0.55, 0.5);
          targetLook.current.set(14, -0.5, 3);
          break;
        case "firstPerson":
          targetPos.current.set(0.8, 0.85, -1.5);
          targetLook.current.set(0.8, 0.75, 12);
          break;
        case "cabin":
          targetPos.current.set(0, 1.4, -5.5);
          targetLook.current.set(0, 0.6, 5);
          break;
        case "cockpit":
          targetPos.current.set(0, 0.95, 7.2);
          targetLook.current.set(0, 0.3, 28);
          break;
        default:
          targetPos.current.set(13, 3.8, 12);
          targetLook.current.set(0, 0, 0);
      }

      camera.position.lerp(targetPos.current, Math.min(1, delta * 2.8));
      if (mode === "mayday" && !disableShake && !reducedMotion) {
        camera.position.x += Math.sin(t * 28) * 0.22;
        camera.position.y += Math.cos(t * 32) * 0.18;
      }
      camera.lookAt(targetLook.current);
      return;
    }

    if (mode === "crash" && jet) {
      const p = Math.min(1, elapsedPhase / 7);
      const intensity = reducedCrashIntensity ? 0.55 : 1;
      const y = 8 - p * p * 31;
      const z = p * 26;
      const bank = (0.45 + p * 0.65) * intensity;
      const noseDown = (0.35 + p * 0.48) * intensity;

      jet.position.set(Math.sin(t * 3.5) * 1.4 * intensity, y, z);
      jet.rotation.set(noseDown, Math.sin(t * 2.2) * 0.18, bank);

      targetPos.current.set(16 - p * 4, y + 7, z - 16);
      targetLook.current.set(jet.position.x, jet.position.y, jet.position.z + 2);
      camera.position.lerp(targetPos.current, Math.min(1, delta * 3));
      if (!disableShake && !reducedMotion) {
        camera.position.x += Math.sin(t * 26) * (0.15 + p * 0.35) * intensity;
        camera.position.y += Math.cos(t * 29) * (0.12 + p * 0.28) * intensity;
      }
      camera.lookAt(targetLook.current);
    }
  });

  const isCabinView = mode === "cabin" || mode === "results";
  const cloudCount = graphicsPreset === "LOW" ? 10 : graphicsPreset === "MEDIUM" ? 20 : 32;
  const gearOut = mode === "airport" ? 1 : mode === "takeoff" ? Math.max(0, 1 - (Date.now() - phaseStartedAt) / 9500) : 0;

  return (
    <>
      <color attach="background" args={[mood.bg]} />
      <fog attach="fog" args={[mood.fog, isCabinView ? 28 : 42, isCabinView ? 80 : 185]} />

      <ambientLight intensity={mode === "results" ? 0.28 : isEmergency ? 0.55 : 0.65} />
      <directionalLight
        position={[24, 32, 18]}
        intensity={mode === "results" ? 0.45 : mood.sunIntensity}
        color={mood.sunColor}
        castShadow={graphicsPreset !== "LOW"}
      />
      <directionalLight position={[-18, 8, -14]} intensity={0.45} color="#38BDF8" />

      {graphicsPreset !== "LOW" && (
        <Environment resolution={128} frames={1}>
          <Lightformer form="ring" intensity={1.8} position={[0, 12, 0]} scale={16} color="#93C5FD" />
          <Lightformer form="rect" intensity={1.4} position={[12, 4, 8]} scale={[8, 4, 1]} color="#FDE68A" />
        </Environment>
      )}

      {isCabinView ? (
        <>
          <CabinInterior
            capacity={capacity}
            passengers={passengers}
            myPlayerId={myPlayerId}
            selectedSeat={selectedSeat}
            winningSeats={winningSeats}
            revealMode={mode === "results"}
            emergency={false}
            onSelectSeat={onSelectSeat}
          />
          <OrbitControls
            makeDefault
            enablePan={false}
            minDistance={6}
            maxDistance={28}
            maxPolarAngle={Math.PI / 2.05}
            target={[0, 0.8, 0]}
          />
        </>
      ) : (
        <>
          <group ref={jetRef}>
            <AircraftExterior
              gearExtended={gearOut}
              engineRpm={mode === "airport" ? 0.25 : mode === "crash" ? 0.35 : 0.92}
              emergency={isEmergency}
              smokeIntensity={mode === "crash" ? 0.95 : mode === "mayday" ? 0.35 : 0}
              landingLights={mode === "airport" || mode === "takeoff"}
            />
          </group>

          {(mode === "airport" || mode === "takeoff") && <AirportEnvironment />}
          {mode === "crash" && <CrashTerrain environment={crashEnvironment} />}
          <CloudLayer
            count={cloudCount}
            speed={mode === "airport" ? 1.5 : mode === "crash" ? 18 : 11}
            tint={mood.cloudTint}
          />
        </>
      )}

      {graphicsPreset === "HIGH" && !reducedMotion && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={1.05} intensity={isEmergency ? 0.55 : 0.32} />
          <Vignette eskil={false} offset={0.22} darkness={isEmergency ? 0.62 : 0.38} />
        </EffectComposer>
      )}
    </>
  );
}

class SceneErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export function FlightScene3D(props: SceneProps) {
  const dpr: [number, number] =
    props.graphicsPreset === "LOW" ? [0.75, 1] : props.graphicsPreset === "MEDIUM" ? [1, 1.5] : [1, 2];

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      if (!gl) props.onWebglError?.();
    } catch {
      props.onWebglError?.();
    }
  }, [props.onWebglError]);

  return (
    <SceneErrorBoundary
      fallback={
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[#080F1E] to-[#14243D] text-slate-300 text-sm p-6 text-center">
          3D rendering unavailable on this device. Multiplayer gameplay, seat exchanges, and Pyth Entropy verification remain fully functional.
        </div>
      }
    >
      <Canvas
        shadows={props.graphicsPreset !== "LOW"}
        dpr={dpr}
        camera={{
          fov: 48,
          near: 0.1,
          far: 400,
          position: props.mode === "cabin" || props.mode === "results" ? [0, 12, 14] : [14, 5, 15],
        }}
        gl={{ antialias: props.graphicsPreset !== "LOW", powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", () => props.onWebglError?.());
        }}
      >
        <DirectorRig {...props} />
      </Canvas>
    </SceneErrorBoundary>
  );
}
