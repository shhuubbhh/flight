// SPDX-License-Identifier: MIT
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import {
  panes,
  reveals,
  exhaust,
  hub,
  strut,
  gearDoor,
  pylon,
  hull,
  wing,
  fin,
  stabilizer,
  nacelle,
  blades,
  windshield,
} from "./airframe";
import { getFuselageLiveryTexture, microFinish, finPaint, getWingSurfaceTexture } from "./aircraftTextures";

import { ease, type Frame } from "../scenes/timeline";
const finish = microFinish();
const glass = [windshield(-1), windshield(1)];
const metal = "#a8b8ca";
const paint = "#47208c";
const dark = "#161322";
const sides = [-1, 1];

export function AeroWing({
  side,
  passenger = false,
  frame,
}: {
  side: number;
  passenger?: boolean;
  frame?: Frame;
}) {
  const root = useRef<T.Group>(null);
  useFrame(() => {
    if (root.current && frame)
      root.current.rotation.z = frame.still
        ? 0
        : frame.bank * 0.035 + 0.009 * Math.sin(frame.seconds * 3.5) * (0.35 + frame.storm);
  });
  return (
    <group ref={root} scale={[side, 1, 1]}>
      <mesh castShadow receiveShadow geometry={wing}>
        <meshStandardMaterial map={getWingSurfaceTexture()} roughness={0.42} metalness={0.28} />
      </mesh>
      {[2.45, 4.4, 6.2].map((x) => (
        <mesh key={x} position={[x, -0.66 + x * 0.093, -2.38]} scale={[0.085, 0.11, 0.87]}>
          <sphereGeometry args={[1, 12, 8]} />
          <meshStandardMaterial color={metal} />
        </mesh>
      ))}
      <mesh position={[9.39, 1.42, -3.42]}>
        <sphereGeometry args={[0.065, 8, 6]} />
        <meshBasicMaterial color={side === 1 ? "#ff3030" : "#22ff93"} toneMapped={false} />
      </mesh>
      {!passenger && (
        <mesh castShadow position={[3.32, 0, 0]} geometry={pylon}>
          <meshStandardMaterial color={metal} />
        </mesh>
      )}
    </group>
  );
}

function Turbofan({
  side,
  rpm,
  frame,
  rolling,
}: {
  side: number;
  rpm: number;
  frame?: Frame;
  rolling: boolean;
}) {
  const rotor = useRef<T.Mesh>(null);
  useFrame(({ clock }) => {
    const t = frame?.seconds ?? clock.elapsedTime;
    if (!rotor.current) return;
    rotor.current.rotation.z = rpm * (rolling ? t * 2 + 6 * Math.max(0, t - 1.6) ** 2 : t * 44);
    rotor.current.parent!.position.y = -1.12 + rpm * 0.004 * Math.sin(67 * t);
  });
  return (
    <group position={[side * 3.32, -1.12, 1.86]}>
      <mesh castShadow geometry={nacelle}>
        <meshStandardMaterial color={paint} metalness={0.32} roughness={0.24} />
      </mesh>
      <mesh position={[0, 0, 0.947]}>
        <torusGeometry args={[0.585, 0.062, 10, 40]} />
        <meshStandardMaterial color="#dfecff" metalness={0.6} roughness={0.24} />
      </mesh>
      <mesh position={[0, 0, 0.52]}>
        <circleGeometry args={[0.525, 48]} />
        <meshStandardMaterial color={dark} />
      </mesh>
      <mesh position={[0, 0, 0.69]} ref={rotor} geometry={blades}>
        <meshStandardMaterial color="#89899b" roughness={0.4} side={T.DoubleSide} metalness={0.65} />
      </mesh>
      <mesh position={[0, 0, 0.77]} scale={[0.128, 0.128, 0.2]}>
        <sphereGeometry args={[1, 18, 12]} />
        <meshStandardMaterial color="#303c49" />
      </mesh>
      <mesh geometry={exhaust}>
        <meshStandardMaterial color={metal} />
      </mesh>
    </group>
  );
}

function Gear({ x, z, frame }: { x: number; z: number; frame?: Frame }) {
  const wheels = useRef<T.Group>(null);
  const gear = useRef<T.Group>(null);
  useFrame(() => {
    if (!frame || !gear.current || !wheels.current) return;
    wheels.current.rotation.x = frame.still ? 0 : frame.roll / 0.29;
    gear.current.rotation.x = -1.43 * ease(0.77, 0.96, frame.progress);
    gear.current.visible = frame.progress < 0.96;
  });
  return (
    <group position={[x, 0, z]}>
      <group ref={gear} position={[0, -0.7, 0]}>
        <mesh geometry={gearDoor} position={[0.19, 0, 0]}>
          <meshStandardMaterial color="#6d5b90" />
        </mesh>
        <mesh geometry={strut} position={[0, -0.65, 0]}>
          <meshStandardMaterial color={metal} />
        </mesh>
        <mesh geometry={strut} position={[0, -0.42, -0.34]} scale={[0.6, 0.46, 0.6]} rotation={[0.72, 0, 0]}>
          <meshStandardMaterial color={metal} />
        </mesh>
        <group ref={wheels} position={[0, -1.53, 0]}>
          {sides.map((side) => (
            <group key={side} position={[side * 0.14, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <mesh castShadow>
                <torusGeometry args={[0.198, 0.092, 9, 24]} />
                <meshStandardMaterial color="#141924" />
              </mesh>
              <mesh geometry={hub} scale={[1, 1, side]}>
                <meshStandardMaterial color={metal} />
              </mesh>
              <mesh position={[0.065, 0.052, 0.086 * side]}>
                <circleGeometry args={[0.026, 10]} />
                <meshBasicMaterial side={T.DoubleSide} color={dark} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}

interface Props {
  gearExtended?: number;
  frame?: Frame;
  high?: boolean;
  engineRpm?: number;

  landingLights?: boolean;
}

export function AircraftExterior({
  frame,
  high,
  gearExtended = 0,
  engineRpm = 1,

  landingLights = false,
}: Props) {
  const beacon = useRef<T.Mesh>(null);
  useFrame(({ clock }) => {
    if (beacon.current)
      beacon.current.visible =
        !!engineRpm && !frame?.noFlash && (frame?.seconds ?? clock.elapsedTime) % 1.48 < 0.165;
  });
  return (
    <group>
      <mesh castShadow receiveShadow geometry={hull}>
        <meshPhysicalMaterial
          clearcoat={high ? 0.36 : 0.16}
          clearcoatRoughness={0.32}
          map={getFuselageLiveryTexture()}
          normalMap={finish.normal}
          aoMap={finish.ao}
          metalness={0.16}
          roughness={0.3}
        />
      </mesh>
      <mesh geometry={reveals}>
        <meshStandardMaterial side={T.DoubleSide} color="#858196" metalness={0.56} />
      </mesh>
      <mesh geometry={panes}>
        <meshStandardMaterial side={T.DoubleSide} color="#201936" roughness={0.14} metalness={0.5} />
      </mesh>
      <mesh castShadow geometry={fin}>
        <meshStandardMaterial map={finPaint()} roughness={0.35} metalness={0.24} />
      </mesh>
      {sides.map((side, i) => (
        <group key={side}>
          <mesh geometry={glass[i]}>
            <meshStandardMaterial side={T.DoubleSide} color="#100d22" roughness={0.17} metalness={0.48} />
          </mesh>
          <mesh castShadow geometry={stabilizer} scale={[side, 1, 1]}>
            <meshStandardMaterial color="#cbdbea" />
          </mesh>
          <AeroWing side={side} frame={frame} />
          <Turbofan side={side} rpm={engineRpm} rolling={landingLights && !gearExtended} frame={frame} />
          {landingLights && (
            <mesh position={[side * 1.45, -0.38, 2.08]}>
              <sphereGeometry args={[0.095, 10, 8]} />
              <meshBasicMaterial color={[5, 4, 3]} />
            </mesh>
          )}
        </group>
      ))}
      <mesh ref={beacon} position={[0, 1.065, 1]}>
        <sphereGeometry args={[0.08, 10, 6]} />
        <meshBasicMaterial color={[6, 0.04, 0.01]} />
      </mesh>
      {(gearExtended > 0 || landingLights) && (
        <group>
          <Gear frame={frame} x={0} z={6.55} />
          <Gear frame={frame} x={1.5} z={-1} />
          <Gear frame={frame} x={-1.5} z={-1} />
        </group>
      )}
    </group>
  );
}
