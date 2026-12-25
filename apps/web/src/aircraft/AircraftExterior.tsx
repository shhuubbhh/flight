import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

export interface AircraftExteriorProps {
  gearExtended?: number; // 0 retracted .. 1 down
  engineRpm?: number; // 0 .. 1
  emergency?: boolean;
  smokeIntensity?: number; // 0 .. 1
  landingLights?: boolean;
  cabinGlow?: number;
}

export function AircraftExterior({
  gearExtended = 0,
  engineRpm = 0.8,
  emergency = false,
  smokeIntensity = 0,
  landingLights = true,
  cabinGlow = 0.85,
}: AircraftExteriorProps) {
  const leftFanRef = useRef<THREE.Group>(null);
  const rightFanRef = useRef<THREE.Group>(null);
  const strobeLeftRef = useRef<THREE.PointLight>(null);
  const strobeRightRef = useRef<THREE.PointLight>(null);
  const beaconRef = useRef<THREE.Mesh>(null);
  const smokeGroupRef = useRef<THREE.Group>(null);

  // Build swept wing geometry procedurally
  const wingGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(10.5, -3.6);
    shape.lineTo(10.8, -2.5);
    shape.lineTo(2.4, 2.3);
    shape.lineTo(0, 2.6);
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.12,
      bevelSegments: 2,
    });
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, []);

  const tailFinGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(3.2, 0);
    shape.lineTo(1.5, 4.1);
    shape.lineTo(-0.3, 4.1);
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    geom.center();
    return geom;
  }, []);

  const hStabGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(4.2, -1.8);
    shape.lineTo(4.3, -1.0);
    shape.lineTo(1.1, 1.4);
    shape.lineTo(0, 1.5);
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.05,
      bevelSegments: 1,
    });
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, []);

  // Passenger window positions along both sides of the fuselage
  const windowOffsets = useMemo(() => {
    const arr: number[] = [];
    for (let z = -5.6; z <= 5.4; z += 0.62) arr.push(z);
    return arr;
  }, []);

  const smokePuffs = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        offset: i,
        spreadX: Math.sin(i * 2.1) * 0.35,
        spreadY: Math.cos(i * 1.7) * 0.25,
      })),
    []
  );

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const fanSpeed = 2 + engineRpm * 24;
    if (leftFanRef.current) leftFanRef.current.rotation.z += delta * fanSpeed;
    if (rightFanRef.current) rightFanRef.current.rotation.z -= delta * fanSpeed;

    const strobeOn = Math.sin(t * 9) > 0.92;
    if (strobeLeftRef.current) strobeLeftRef.current.intensity = strobeOn ? 8 : 0.4;
    if (strobeRightRef.current) strobeRightRef.current.intensity = strobeOn ? 8 : 0.4;

    if (beaconRef.current) {
      const mat = beaconRef.current.material as THREE.MeshStandardMaterial;
      const pulse = emergency ? Math.sin(t * 18) > 0 : Math.sin(t * 4) > 0.6;
      mat.emissiveIntensity = pulse ? 4.5 : 0.3;
    }

    if (smokeGroupRef.current && smokeIntensity > 0.02) {
      smokeGroupRef.current.children.forEach((child, i) => {
        const phase = (t * 2.4 + i * 0.22) % 3.2;
        const p = phase / 3.2;
        child.position.set(
          -3.6 + smokePuffs[i % smokePuffs.length].spreadX * p * 2.2,
          -0.65 + p * 0.9 + smokePuffs[i % smokePuffs.length].spreadY * p,
          -1.8 - p * 12.5
        );
        const s = 0.35 + p * 2.2;
        child.scale.set(s, s, s);
      });
    }
  });

  const gearY = -1.65 * gearExtended;
  const gearScale = Math.max(0.001, gearExtended);
  const windowColor = emergency ? "#EF4444" : "#BAE6FD";

  return (
    <group name="flight404-aircraft">
      {/* Main Fuselage */}
      <mesh castShadow receiveShadow rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.45, 1.45, 14.5, 32]} />
        <meshStandardMaterial color="#E6EEF7" metalness={0.55} roughness={0.22} />
      </mesh>

      {/* Navy Aviation Belly & Livery Accent */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.32, 0]}>
        <cylinderGeometry args={[1.43, 1.43, 14.4, 24, 1, false, Math.PI * 0.68, Math.PI * 0.64]} />
        <meshStandardMaterial color="#0F2544" metalness={0.4} roughness={0.35} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.02, 0.2]}>
        <cylinderGeometry args={[1.462, 1.462, 13.8, 32, 1, true, Math.PI * 0.44, Math.PI * 0.08]} />
        <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={0.25} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.02, 0.2]}>
        <cylinderGeometry args={[1.462, 1.462, 13.8, 32, 1, true, -Math.PI * 0.52, Math.PI * 0.08]} />
        <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={0.25} side={THREE.DoubleSide} />
      </mesh>

      {/* Nose Cone */}
      <mesh castShadow position={[0, 0, 7.25]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1.75, 1]}>
        <sphereGeometry args={[1.45, 28, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#E6EEF7" metalness={0.55} roughness={0.2} />
      </mesh>

      {/* Cockpit Windshield Glazing */}
      <mesh position={[0, 0.62, 8.1]} rotation={[0.52, 0, 0]}>
        <boxGeometry args={[1.65, 0.45, 0.72]} />
        <meshStandardMaterial
          color="#091527"
          metalness={0.95}
          roughness={0.08}
          emissive={emergency ? "#EF4444" : "#1E3A5F"}
          emissiveIntensity={emergency ? 0.9 : 0.35}
        />
      </mesh>

      {/* Tail Cone */}
      <mesh castShadow position={[0, 0.22, -9.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <coneGeometry args={[1.45, 5.2, 28]} />
        <meshStandardMaterial color="#E6EEF7" metalness={0.55} roughness={0.24} />
      </mesh>

      {/* Vertical Tail Stabilizer (with Flight 404 sky accent) */}
      <group position={[0, 2.55, -8.85]} rotation={[0, Math.PI / 2, 0]}>
        <mesh castShadow geometry={tailFinGeometry}>
          <meshStandardMaterial color="#0F2544" metalness={0.35} roughness={0.3} />
        </mesh>
        <mesh position={[0.55, 0.35, 0]} scale={[0.45, 0.78, 1.1]}>
          <boxGeometry args={[2.1, 2.8, 0.28]} />
          <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={0.35} />
        </mesh>
      </group>

      {/* Horizontal Stabilizers */}
      <mesh castShadow geometry={hStabGeometry} position={[0.5, 0.6, -9.4]} rotation={[0, 0, 0.06]}>
        <meshStandardMaterial color="#CBD5E1" metalness={0.5} roughness={0.28} />
      </mesh>
      <mesh
        castShadow
        geometry={hStabGeometry}
        position={[-0.5, 0.6, -9.4]}
        rotation={[0, 0, -0.06]}
        scale={[-1, 1, 1]}
      >
        <meshStandardMaterial color="#CBD5E1" metalness={0.5} roughness={0.28} />
      </mesh>

      {/* Main Swept Wings + Winglets */}
      <group position={[0, -0.58, 0.6]}>
        {/* Port Wing (Right side facing +Z is -X) */}
        <mesh castShadow receiveShadow geometry={wingGeometry} position={[1.0, 0, 0]} rotation={[0, 0, 0.075]}>
          <meshStandardMaterial color="#DDE6F2" metalness={0.55} roughness={0.25} />
        </mesh>
        <mesh castShadow position={[11.45, 1.38, -2.95]} rotation={[0, 0, -0.25]}>
          <boxGeometry args={[0.16, 1.55, 1.1]} />
          <meshStandardMaterial color="#0EA5E9" emissive="#0284C7" emissiveIntensity={0.3} />
        </mesh>
        {/* Starboard Nav Light (Green) */}
        <mesh position={[11.55, 0.72, -3.05]}>
          <sphereGeometry args={[0.14, 12, 12]} />
          <meshStandardMaterial color="#22C55E" emissive="#22C55E" emissiveIntensity={3.5} />
        </mesh>
        <pointLight ref={strobeRightRef} position={[11.7, 0.75, -3.1]} color="#FFFFFF" distance={14} intensity={0.4} />

        {/* Mirrored Wing */}
        <mesh
          castShadow
          receiveShadow
          geometry={wingGeometry}
          position={[-1.0, 0, 0]}
          rotation={[0, 0, -0.075]}
          scale={[-1, 1, 1]}
        >
          <meshStandardMaterial color="#DDE6F2" metalness={0.55} roughness={0.25} />
        </mesh>
        <mesh castShadow position={[-11.45, 1.38, -2.95]} rotation={[0, 0, 0.25]}>
          <boxGeometry args={[0.16, 1.55, 1.1]} />
          <meshStandardMaterial color="#0EA5E9" emissive="#0284C7" emissiveIntensity={0.3} />
        </mesh>
        {/* Port Nav Light (Red) */}
        <mesh position={[-11.55, 0.72, -3.05]}>
          <sphereGeometry args={[0.14, 12, 12]} />
          <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={3.5} />
        </mesh>
        <pointLight ref={strobeLeftRef} position={[-11.7, 0.75, -3.1]} color="#FFFFFF" distance={14} intensity={0.4} />
      </group>

      {/* Twin Underwing Turbofan Engines */}
      {[-3.6, 3.6].map((xPos, idx) => (
        <group key={xPos} position={[xPos, -1.05, 0.9]}>
          {/* Pylon */}
          <mesh position={[0, 0.65, -0.2]}>
            <boxGeometry args={[0.28, 0.75, 1.9]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.6} roughness={0.3} />
          </mesh>
          {/* Cowling */}
          <mesh castShadow rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.72, 0.62, 2.7, 24]} />
            <meshStandardMaterial color="#F1F5F9" metalness={0.6} roughness={0.22} />
          </mesh>
          {/* Intake Lip */}
          <mesh position={[0, 0, 1.35]} rotation={[0, 0, 0]}>
            <torusGeometry args={[0.68, 0.08, 12, 24]} />
            <meshStandardMaterial color="#38BDF8" metalness={0.85} roughness={0.18} />
          </mesh>
          {/* Spinning Fan Blades */}
          <group ref={idx === 0 ? leftFanRef : rightFanRef} position={[0, 0, 1.15]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.22, 0.35, 16]} />
              <meshStandardMaterial color="#1E293B" metalness={0.8} roughness={0.25} />
            </mesh>
            {[0, 1, 2, 3, 4, 5].map((b) => (
              <mesh key={b} rotation={[0, 0, (b * Math.PI) / 3]} position={[0, 0, 0]}>
                <boxGeometry args={[1.18, 0.14, 0.06]} />
                <meshStandardMaterial color="#475569" metalness={0.9} roughness={0.2} />
              </mesh>
            ))}
          </group>
          {/* Subtle engine exhaust glow */}
          <mesh position={[0, 0, -1.42]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.42, 0.25, 0.3, 16]} />
            <meshStandardMaterial
              color={emergency ? "#EF4444" : "#38BDF8"}
              emissive={emergency ? "#F97316" : "#0EA5E9"}
              emissiveIntensity={0.4 + engineRpm * 1.4}
            />
          </mesh>
        </group>
      ))}

      {/* Passenger Windows Strip */}
      {windowOffsets.map((z) => (
        <group key={z}>
          <mesh position={[1.41, 0.35, z]}>
            <boxGeometry args={[0.08, 0.32, 0.24]} />
            <meshStandardMaterial
              color={windowColor}
              emissive={windowColor}
              emissiveIntensity={cabinGlow}
            />
          </mesh>
          <mesh position={[-1.41, 0.35, z]}>
            <boxGeometry args={[0.08, 0.32, 0.24]} />
            <meshStandardMaterial
              color={windowColor}
              emissive={windowColor}
              emissiveIntensity={cabinGlow}
            />
          </mesh>
        </group>
      ))}

      {/* Dorsal Anti-Collision Beacon */}
      <mesh ref={beaconRef} position={[0, 1.52, -0.5]}>
        <sphereGeometry args={[0.14, 12, 12]} />
        <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={2.5} />
      </mesh>

      {/* Landing Lights */}
      {landingLights && (
        <spotLight
          position={[0, -0.8, 7.6]}
          target-position={[0, -4, 30]}
          angle={0.45}
          penumbra={0.6}
          intensity={3.5}
          distance={45}
          color="#E0F2FE"
        />
      )}

      {/* Retractable Landing Gear */}
      {gearExtended > 0.02 && (
        <group scale={[1, gearScale, 1]}>
          {/* Nose Gear */}
          <group position={[0, gearY * 0.52, 6.2]}>
            <mesh>
              <cylinderGeometry args={[0.09, 0.09, 1.5, 10]} />
              <meshStandardMaterial color="#64748B" metalness={0.8} roughness={0.25} />
            </mesh>
            <mesh position={[0.18, -0.78, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.3, 0.3, 0.16, 16]} />
              <meshStandardMaterial color="#0F172A" roughness={0.85} />
            </mesh>
            <mesh position={[-0.18, -0.78, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.3, 0.3, 0.16, 16]} />
              <meshStandardMaterial color="#0F172A" roughness={0.85} />
            </mesh>
          </group>
          {/* Main Gear */}
          {[-1.95, 1.95].map((x) => (
            <group key={x} position={[x, gearY * 0.52, -0.7]}>
              <mesh>
                <cylinderGeometry args={[0.12, 0.12, 1.5, 10]} />
                <meshStandardMaterial color="#64748B" metalness={0.8} roughness={0.25} />
              </mesh>
              <mesh position={[0.24, -0.82, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.42, 0.42, 0.22, 16]} />
                <meshStandardMaterial color="#0F172A" roughness={0.85} />
              </mesh>
              <mesh position={[-0.24, -0.82, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.42, 0.42, 0.22, 16]} />
                <meshStandardMaterial color="#0F172A" roughness={0.85} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* Stylized Smoke Trail (Crash sequence) */}
      {smokeIntensity > 0.02 && (
        <group ref={smokeGroupRef}>
          {smokePuffs.map((_, i) => (
            <mesh key={i}>
              <dodecahedronGeometry args={[0.55, 1]} />
              <meshStandardMaterial
                color={i % 3 === 0 ? "#475569" : "#94A3B8"}
                transparent
                opacity={Math.min(0.65, smokeIntensity * 0.58)}
                roughness={0.95}
              />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}
