import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { getSoftCloudTexture } from "../aircraft/aircraftTextures";

import type { Frame } from "./timeline";
export function Dust({ frame }: { frame: Frame }) {
  const ref = useRef<T.Group>(null);
  useFrame(() => {
    const t = frame.impact;
    ref.current!.visible = !frame.gentle && t >= 0 && t < 3;
    if (!ref.current!.visible) return;
    for (let i = 0; i < ref.current!.children.length; i++) {
      const child = ref.current!.children[i] as T.Sprite;
      const r = (3 + (i % 7)) * t;
      child.position.set(Math.cos(i * 4.1) * r, t * (1.2 + (i % 4)), Math.sin(i * 4.1) * r);
      child.scale.setScalar(2 + t * 4);
      child.material.opacity = 0.52 * (1 - t / 3);
    }
  });
  return (
    <group ref={ref}>
      {Array.from({ length: 36 }, (_, i) => (
        <sprite key={i}>
          <spriteMaterial color="#d6b59c" map={getSoftCloudTexture()} transparent depthWrite={false} />
        </sprite>
      ))}
    </group>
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
