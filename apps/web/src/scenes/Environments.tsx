import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { CrashEnvironment, TimeOfDay } from "@flight404/game-types";
import * as THREE from "three";

interface CloudLayerProps {
  count?: number;
  speed?: number;
  tint?: string;
}

export function CloudLayer({ count = 28, speed = 8, tint = "#F1F5F9" }: CloudLayerProps) {
  const groupRef = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    // Deterministic seeded PRNG for cosmetic cloud placement
    let seed = 4042026;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      x: (rand() - 0.5) * 160,
      y: -12 + rand() * 26,
      z: (rand() - 0.5) * 200,
      scale: 2.2 + rand() * 4.5,
      opacity: 0.42 + rand() * 0.35,
    }));
  }, [count]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    groupRef.current.children.forEach((child) => {
      child.position.z -= delta * speed;
      if (child.position.z < -105) {
        child.position.z = 105;
      }
    });
  });

  return (
    <group ref={groupRef}>
      {clouds.map((c) => (
        <group key={c.id} position={[c.x, c.y, c.z]} scale={c.scale}>
          <mesh>
            <sphereGeometry args={[1.4, 10, 10]} />
            <meshStandardMaterial color={tint} transparent opacity={c.opacity} roughness={1} />
          </mesh>
          <mesh position={[1.1, -0.25, 0.2]}>
            <sphereGeometry args={[1.05, 10, 10]} />
            <meshStandardMaterial color={tint} transparent opacity={c.opacity * 0.9} roughness={1} />
          </mesh>
          <mesh position={[-1.0, -0.3, -0.15]}>
            <sphereGeometry args={[0.95, 10, 10]} />
            <meshStandardMaterial color={tint} transparent opacity={c.opacity * 0.85} roughness={1} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function AirportEnvironment() {
  return (
    <group name="airport-environment" position={[0, -2.55, 0]}>
      {/* Tarmac / Apron */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 18]}>
        <planeGeometry args={[280, 320]} />
        <meshStandardMaterial color="#182230" roughness={0.92} />
      </mesh>

      {/* Main Runway */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 55]}>
        <planeGeometry args={[18, 220]} />
        <meshStandardMaterial color="#0F172A" roughness={0.88} />
      </mesh>

      {/* Runway Centerline Dashes */}
      {Array.from({ length: 22 }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, -40 + i * 9.5]}>
          <planeGeometry args={[0.55, 4.2]} />
          <meshStandardMaterial color="#F8FAFC" emissive="#F8FAFC" emissiveIntensity={0.35} />
        </mesh>
      ))}

      {/* Runway Edge Lights */}
      {Array.from({ length: 20 }, (_, i) => {
        const z = -35 + i * 10;
        return (
          <group key={i}>
            <mesh position={[-9.3, 0.25, z]}>
              <sphereGeometry args={[0.2, 8, 8]} />
              <meshStandardMaterial color="#38BDF8" emissive="#38BDF8" emissiveIntensity={2.8} />
            </mesh>
            <mesh position={[9.3, 0.25, z]}>
              <sphereGeometry args={[0.2, 8, 8]} />
              <meshStandardMaterial color="#38BDF8" emissive="#38BDF8" emissiveIntensity={2.8} />
            </mesh>
          </group>
        );
      })}

      {/* Airport Terminal Building */}
      <group position={[-30, 0, -4]}>
        <mesh castShadow receiveShadow position={[0, 5.5, 0]}>
          <boxGeometry args={[18, 11, 64]} />
          <meshStandardMaterial color="#1E293B" metalness={0.35} roughness={0.45} />
        </mesh>
        {/* Terminal Glass Facade */}
        <mesh position={[9.05, 5.2, 0]}>
          <boxGeometry args={[0.2, 7.6, 58]} />
          <meshStandardMaterial
            color="#38BDF8"
            emissive="#0EA5E9"
            emissiveIntensity={0.65}
            metalness={0.9}
            roughness={0.12}
          />
        </mesh>
        {/* Jet Bridge */}
        <mesh castShadow position={[16.5, 3.8, 3.5]}>
          <boxGeometry args={[15, 2.2, 2.6]} />
          <meshStandardMaterial color="#64748B" roughness={0.55} />
        </mesh>
      </group>

      {/* Air Traffic Control Tower */}
      <group position={[-28, 0, -48]}>
        <mesh castShadow position={[0, 12, 0]}>
          <cylinderGeometry args={[2.2, 3.2, 24, 12]} />
          <meshStandardMaterial color="#334155" roughness={0.6} />
        </mesh>
        <mesh position={[0, 25.5, 0]}>
          <cylinderGeometry args={[4.4, 3.2, 3.6, 12]} />
          <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={0.55} />
        </mesh>
      </group>

      {/* Ground Support Vehicle (Pushback Tug) */}
      <group position={[6.5, 0.7, 9.5]}>
        <mesh castShadow>
          <boxGeometry args={[2.2, 1.2, 3.4]} />
          <meshStandardMaterial color="#F59E0B" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.85, -0.4]}>
          <boxGeometry args={[1.9, 0.8, 1.6]} />
          <meshStandardMaterial color="#1E293B" />
        </mesh>
      </group>
    </group>
  );
}

export function CrashTerrain({ environment }: { environment: CrashEnvironment }) {
  const palette: Record<CrashEnvironment, { base: string; accent: string; rough: number; metal: number }> = {
    ocean: { base: "#0B3B5E", accent: "#0EA5E9", rough: 0.22, metal: 0.6 },
    desert: { base: "#B47B44", accent: "#D99B5E", rough: 0.95, metal: 0.05 },
    snow: { base: "#DDE8F3", accent: "#94B2CE", rough: 0.75, metal: 0.1 },
    island: { base: "#0A4A63", accent: "#22A06B", rough: 0.35, metal: 0.3 },
    grassland: { base: "#2C5E3B", accent: "#4A804D", rough: 0.92, metal: 0.05 },
  };
  const style = palette[environment] ?? palette.ocean;
  const hills = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        x: Math.sin(i * 1.9) * 55,
        z: Math.cos(i * 2.3) * 55,
        r: 8 + (i % 4) * 5,
        h: environment === "ocean" ? 0.5 : 5 + (i % 5) * 3.5,
      })),
    [environment]
  );

  return (
    <group position={[0, -28, 0]}>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[320, 320, 24, 24]} />
        <meshStandardMaterial color={style.base} roughness={style.rough} metalness={style.metal} />
      </mesh>
      {environment !== "ocean" &&
        hills.map((h, i) => (
          <mesh key={i} position={[h.x, h.h / 2 - 0.5, h.z]}>
            <coneGeometry args={[h.r, h.h, 8]} />
            <meshStandardMaterial color={style.accent} roughness={0.9} />
          </mesh>
        ))}
      {environment === "island" && (
        <mesh position={[0, 1.4, 0]}>
          <cylinderGeometry args={[18, 26, 3.2, 16]} />
          <meshStandardMaterial color="#D6B579" roughness={0.95} />
        </mesh>
      )}
    </group>
  );
}

export function SkyMoodConfig(timeOfDay: TimeOfDay, emergency: boolean) {
  if (emergency) {
    return { bg: "#1A070B", fog: "#2A0A10", sunColor: "#EF4444", sunIntensity: 1.5, cloudTint: "#6B4349" };
  }
  if (timeOfDay === "night") {
    return { bg: "#050B18", fog: "#0A1428", sunColor: "#60A5FA", sunIntensity: 1.1, cloudTint: "#334155" };
  }
  if (timeOfDay === "day") {
    return { bg: "#0E2D52", fog: "#2A5885", sunColor: "#FFF5E0", sunIntensity: 2.2, cloudTint: "#F1F5F9" };
  }
  return { bg: "#0C1A32", fog: "#1E3A5F", sunColor: "#FDBB74", sunIntensity: 1.9, cloudTint: "#CBD5E1" };
}
