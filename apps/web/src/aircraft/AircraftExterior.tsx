// SPDX-License-Identifier: MIT
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { hull, wing, fin, stabilizer, nacelle, blades, windshield } from "./airframe";
import { getFuselageLiveryTexture, getFuselageBumpTexture, getWingSurfaceTexture } from "./aircraftTextures";

const glass = [windshield(-1), windshield(1)];
const metal = "#a8b8ca";
const paint = "#055398";
const dark = "#101c2d";
const sides = [-1, 1];

export function AeroWing({ side, passenger = false }: { side: number; passenger?: boolean }) {
  return (
    <group scale={[side, 1, 1]}>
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
        <mesh castShadow position={[3.32, -0.58, 1.25]} rotation={[-0.25, 0, 0]}>
          <boxGeometry args={[0.24, 0.67, 2.25]} />
          <meshStandardMaterial color={metal} />
        </mesh>
      )}
    </group>
  );
}

function Turbofan({ side, rpm }: { side: number; rpm: number }) {
  const rotor = useRef<T.Mesh>(null);
  useFrame((_, dt) => {
    if (rotor.current) rotor.current.rotation.z += dt * rpm * 17;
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
      <mesh position={[0, 0, -0.36]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.535, 0.36, 1.94, 32]} />
        <meshStandardMaterial color={dark} />
      </mesh>
      <mesh position={[0, 0, 0.69]} ref={rotor} geometry={blades}>
        <meshStandardMaterial color="#748694" metalness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.77]} scale={[0.128, 0.128, 0.2]}>
        <sphereGeometry args={[1, 18, 12]} />
        <meshStandardMaterial color="#303c49" />
      </mesh>
      <mesh position={[0, 0, -1.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.24, 0.74, 20]} />
        <meshStandardMaterial color={metal} />
      </mesh>
    </group>
  );
}

function Gear({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, -1.34, 0]}>
        <cylinderGeometry args={[0.085, 0.055, 1.86, 10]} />
        <meshStandardMaterial color={metal} />
      </mesh>
      {sides.map((side) => (
        <group key={side} position={[side * 0.14, -2.23, 0]} rotation={[0, Math.PI / 2, 0]}>
          <mesh castShadow>
            <torusGeometry args={[0.198, 0.092, 9, 24]} />
            <meshStandardMaterial color="#141924" />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.14, 0.14, 0.165, 12]} />
            <meshStandardMaterial color={metal} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

interface Props {
  gearExtended?: number;
  takeoffStart?: number;
  engineRpm?: number;
  emergency?: boolean;
  landingLights?: boolean;
}

export function AircraftExterior({
  takeoffStart,
  gearExtended = 0,
  engineRpm = 1,
  emergency = false,
  landingLights = false,
}: Props) {
  const gear = useRef<T.Group>(null);
  useFrame(() => {
    if (!gear.current || takeoffStart === undefined) return;
    const retract = T.MathUtils.smoothstep((Date.now() - takeoffStart) / 1000, 7.9, 9.6);
    gear.current.visible = retract < 1;
    gear.current.position.y = retract * 1.82;
    gear.current.scale.x = 1 - retract * 0.7;
  });
  const beacon = useRef<T.Mesh>(null);
  useFrame(({ clock }) => {
    if (beacon.current) beacon.current.visible = clock.elapsedTime % 1.4 < 0.15;
  });
  return (
    <group>
      <mesh castShadow receiveShadow geometry={hull}>
        <meshStandardMaterial
          map={getFuselageLiveryTexture()}
          bumpMap={getFuselageBumpTexture()}
          bumpScale={0.008}
          metalness={0.16}
          roughness={0.3}
        />
      </mesh>
      <mesh castShadow geometry={fin}>
        <meshStandardMaterial color={paint} />
      </mesh>
      <mesh position={[0, 2.38, -7.98]} rotation={[-0.77, 0, 0]}>
        <boxGeometry args={[0.215, 2.62, 0.18]} />
        <meshStandardMaterial color="#48daff" />
      </mesh>
      {sides.map((side, i) => (
        <group key={side}>
          <mesh geometry={glass[i]}>
            <meshStandardMaterial side={T.DoubleSide} color="#071b32" roughness={0.17} metalness={0.48} />
          </mesh>
          <mesh castShadow geometry={stabilizer} scale={[side, 1, 1]}>
            <meshStandardMaterial color="#cbdbea" />
          </mesh>
          <AeroWing side={side} />
          <Turbofan side={side} rpm={engineRpm} />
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
      {(gearExtended > 0 || takeoffStart !== undefined) && (
        <group ref={gear}>
          <Gear x={0} z={6.55} />
          <Gear x={1.5} z={-1} />
          <Gear x={-1.5} z={-1} />
        </group>
      )}
      {emergency && <pointLight position={[-3.4, -1, -0.4]} color="#ff5b21" intensity={12} distance={6} />}
    </group>
  );
}
