import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { getSoftCloudTexture } from "../aircraft/aircraftTextures";

export function Plume({
  impact = false,
  water = false,
  start,
  still = false,
}: {
  impact?: boolean;
  water?: boolean;
  start: number;
  still?: boolean;
}) {
  const ref = useRef<T.Points>(null);
  const count = impact ? 260 : 60;
  const pos = useMemo(() => new Float32Array(count * 3), [count]);
  useFrame(() => {
    if (!ref.current) return;
    const elapsed = (Date.now() - start) / 1000;
    ref.current.visible = elapsed >= 0;
    if (elapsed < 0) return;
    const t = still ? 0.8 : elapsed;
    const mat = ref.current.material as T.PointsMaterial;
    mat.opacity = impact ? Math.max(0, 0.86 - t * 0.33) : 0.46;
    for (let i = 0; i < count; i++) {
      const age = impact ? Math.min(t, 2.65) : (t + i * 0.137) % 1.8;
      const r = age * (impact ? 2 + (i % 13) * 0.39 : 1);
      pos[i * 3] = Math.cos(i * 2.4) * r;
      pos[i * 3 + 1] = impact
        ? Math.max(0.2, (4 + (i % 11)) * age - 4.9 * age * age)
        : age * (1.5 + Math.sin(i * 92));
      pos[i * 3 + 2] = impact ? Math.sin(i * 2.4) * r : -age * 14;
    }
    ref.current.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
      </bufferGeometry>
      <pointsMaterial
        transparent
        map={getSoftCloudTexture()}
        size={impact ? 3.7 : 3}
        depthWrite={false}
        color={water ? "#cbefff" : impact ? "#ffab54" : "#292738"}
      />
    </points>
  );
}
// Camera-space inner glazing and recessed rim for the passenger window.
export function WindowTrim() {
  const ref = useRef<T.Group>(null);
  useFrame(({ camera, size }) => {
    if (!ref.current) return;
    ref.current.position.copy(camera.position);
    ref.current.quaternion.copy(camera.quaternion);
    ref.current.scale.x = size.width / size.height;
  });
  return (
    <group ref={ref}>
      <mesh position={[0, 0, -0.24]} scale={[1, 0.95, 1]}>
        <torusGeometry args={[0.143, 0.056, 16, 64]} />
        <meshStandardMaterial color="#c6d6e5" roughness={0.48} />
      </mesh>
    </group>
  );
}
