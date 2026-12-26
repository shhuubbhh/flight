import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { getAvatar } from "@flight404/shared";

interface PassengerCharacterProps {
  avatarId: string;
  name: string;
  seated?: boolean;
  still?: boolean;
  mood?: "idle" | "panic" | "celebrate" | "eliminated";
  showTag?: boolean;
  tagAccent?: "default" | "me" | "host" | "winner";
  scale?: number;
  phaseOffset?: number;
}

/**
 * Stylized articulated 3D passenger character (NO emojis!).
 * Supports standing airport lobby pose and seated aircraft cabin pose,
 * with smooth procedural breathing, waving, bracing, and celebration animations.
 */
export function PassengerCharacter({
  avatarId,
  name,
  seated = false,
  still,
  mood = "idle",
  showTag = true,
  tagAccent = "default",
  scale = 1,
  phaseOffset = 0,
}: PassengerCharacterProps) {
  const avatar = getAvatar(avatarId);
  const bodyRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);

  const skinTones = ["#F1D2B6", "#D9A982", "#B97D56", "#8C5A3C", "#F6E0CE"];
  const skinColor = skinTones[Math.abs(avatarId.charCodeAt(0) + name.length) % skinTones.length];
  const shirtColor = mood === "celebrate" ? "#22C55E" : avatar.color;
  const pantColor = mood === "eliminated" ? "#1E293B" : "#1E3A5F";

  useFrame((state) => {
    const t = (still ? 0 : state.clock.elapsedTime) + phaseOffset;
    if (bodyRef.current) {
      if (mood === "panic") {
        bodyRef.current.rotation.x = seated ? 0.42 + Math.sin(t * 16) * 0.06 : 0.12;
        bodyRef.current.position.x = Math.sin(t * 22) * 0.025;
      } else if (mood === "celebrate") {
        bodyRef.current.position.y = Math.abs(Math.sin(t * 6.5)) * (seated ? 0.08 : 0.22);
        bodyRef.current.rotation.x = 0;
      } else {
        bodyRef.current.position.y = Math.sin(t * 2.2) * 0.015;
        bodyRef.current.rotation.x = 0;
        bodyRef.current.position.x = 0;
      }
    }

    if (headRef.current) {
      if (mood === "idle") {
        headRef.current.rotation.y = Math.sin(t * 0.9) * 0.22;
      } else if (mood === "panic") {
        headRef.current.rotation.z = Math.sin(t * 14) * 0.1;
      } else if (mood === "celebrate") {
        headRef.current.rotation.y = Math.sin(t * 3.5) * 0.18;
      }
    }

    if (leftArmRef.current && rightArmRef.current) {
      if (mood === "celebrate") {
        leftArmRef.current.rotation.x = -2.6 + Math.sin(t * 8) * 0.25;
        rightArmRef.current.rotation.x = -2.6 - Math.sin(t * 8) * 0.25;
      } else if (mood === "panic") {
        leftArmRef.current.rotation.x = -1.9 + Math.sin(t * 15) * 0.15;
        rightArmRef.current.rotation.x = -1.9 - Math.sin(t * 15) * 0.15;
      } else if (!seated) {
        leftArmRef.current.rotation.x = Math.sin(t * 1.8) * 0.08;
        rightArmRef.current.rotation.x = -Math.sin(t * 1.8) * 0.08;
      } else {
        leftArmRef.current.rotation.x = -0.55;
        rightArmRef.current.rotation.x = -0.55;
      }
    }
  });

  const tagCls =
    tagAccent === "winner"
      ? "bg-[#22C55E] text-[#041409] border-white"
      : tagAccent === "me"
        ? "bg-[#38BDF8] text-[#04101f] border-white"
        : tagAccent === "host"
          ? "bg-[#F59E0B] text-[#1c1002] border-amber-200"
          : "bg-[#080F1E]/85 text-white border-white/25";

  return (
    <group scale={scale}>
      <group ref={bodyRef}>
        {/* Torso / Jacket */}
        <mesh castShadow position={[0, seated ? 0.32 : 0.96, 0]}>
          <capsuleGeometry args={[0.17, 0.28, 6, 12]} />
          <meshStandardMaterial color={shirtColor} roughness={0.48} metalness={0.08} />
        </mesh>

        {/* Small backpack / carry-on visual for standing lobby characters */}
        {!seated && (
          <mesh castShadow position={[0, 0.98, -0.18]}>
            <boxGeometry args={[0.26, 0.34, 0.14]} />
            <meshStandardMaterial color="#0F172A" roughness={0.7} />
          </mesh>
        )}

        {/* Arms */}
        <group ref={leftArmRef} position={[-0.22, seated ? 0.44 : 1.08, 0]}>
          <mesh castShadow position={[0, -0.16, 0]}>
            <capsuleGeometry args={[0.055, 0.22, 4, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.32, 0]}>
            <sphereGeometry args={[0.055, 8, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.6} />
          </mesh>
        </group>
        <group ref={rightArmRef} position={[0.22, seated ? 0.44 : 1.08, 0]}>
          <mesh castShadow position={[0, -0.16, 0]}>
            <capsuleGeometry args={[0.055, 0.22, 4, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.32, 0]}>
            <sphereGeometry args={[0.055, 8, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.6} />
          </mesh>
        </group>

        {/* Head & Hair/Cap */}
        <group ref={headRef} position={[0, seated ? 0.72 : 1.38, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.155, 16, 16]} />
            <meshStandardMaterial color={skinColor} roughness={0.52} />
          </mesh>
          {/* Stylized Hair / Helmet Cap */}
          <mesh position={[0, 0.055, -0.02]}>
            <sphereGeometry args={[0.16, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color="#1E293B" roughness={0.65} />
          </mesh>
          {/* Eyes */}
          <mesh position={[-0.055, 0.015, 0.14]}>
            <sphereGeometry args={[0.02, 8, 8]} />
            <meshStandardMaterial color="#0F172A" />
          </mesh>
          <mesh position={[0.055, 0.015, 0.14]}>
            <sphereGeometry args={[0.02, 8, 8]} />
            <meshStandardMaterial color="#0F172A" />
          </mesh>
        </group>

        {/* Legs */}
        {seated ? (
          <>
            <mesh position={[-0.09, 0.04, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
              <capsuleGeometry args={[0.068, 0.24, 4, 8]} />
              <meshStandardMaterial color={pantColor} roughness={0.7} />
            </mesh>
            <mesh position={[0.09, 0.04, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
              <capsuleGeometry args={[0.068, 0.24, 4, 8]} />
              <meshStandardMaterial color={pantColor} roughness={0.7} />
            </mesh>
          </>
        ) : (
          <>
            <mesh castShadow position={[-0.095, 0.42, 0]}>
              <capsuleGeometry args={[0.072, 0.48, 4, 8]} />
              <meshStandardMaterial color={pantColor} roughness={0.7} />
            </mesh>
            <mesh castShadow position={[0.095, 0.42, 0]}>
              <capsuleGeometry args={[0.072, 0.48, 4, 8]} />
              <meshStandardMaterial color={pantColor} roughness={0.7} />
            </mesh>
            {/* Shoes */}
            <mesh position={[-0.095, 0.06, 0.04]}>
              <boxGeometry args={[0.12, 0.09, 0.2]} />
              <meshStandardMaterial color="#0F172A" roughness={0.6} />
            </mesh>
            <mesh position={[0.095, 0.06, 0.04]}>
              <boxGeometry args={[0.12, 0.09, 0.2]} />
              <meshStandardMaterial color="#0F172A" roughness={0.6} />
            </mesh>
          </>
        )}
      </group>

      {showTag && (
        <Html
          position={[0, seated ? 1.12 : 1.82, 0]}
          zIndexRange={[8, 1]}
          center
          distanceFactor={seated ? 11 : 15}
          style={{ pointerEvents: "none" }}
        >
          <div
            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold whitespace-nowrap border shadow-lg ${tagCls}`}
          >
            {name}
          </div>
        </Html>
      )}
    </group>
  );
}
