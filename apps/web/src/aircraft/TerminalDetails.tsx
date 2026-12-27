import { useMemo, useRef, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type Frame } from "../scenes/timeline";
import { loft } from "./airframe";

const tub = loft(
  [
    [0, 0.34],
    [0.12, 0.4],
    [0.68, 0.49],
    [0.72, 0.51],
    [0.76, 0.47],
    [0.73, 0],
  ],
  24,
).rotateX(-Math.PI / 2);
const leaves = mergeGeometries(
  Array.from({ length: 43 }, (_, i) => {
    const g = new T.PlaneGeometry(0.21, 1, 2, 10);
    const p = g.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const t = p.getY(j) + 0.5;
      p.setXYZ(
        j,
        p.getX(j) * Math.sin(Math.PI * t) ** 0.58,
        t * (1.8 - 0.024 * i) - t * t * t * 0.48,
        t * (0.1 + i * 0.016) + Math.abs(p.getX(j)) * 0.48,
      );
    }
    g.computeVertexNormals();
    return g.rotateY(i * 2.4).translate(0, 0.7, 0);
  }),
);
const lights = mergeGeometries(
  Array.from({ length: 50 }, (_, i) =>
    new T.SphereGeometry(0.067, 6, 4).translate(-49 + 2 * i, 0.12, -29 - (i % 2) * 10),
  ),
);
const ribs = mergeGeometries(
  Array.from({ length: 25 }, (_, i) => new T.BoxGeometry(0.16, 0.44, 46).translate((i - 12) * 1.38, 7.8, 14)),
);
export function TerminalDetails({ frame }: { frame: Frame }) {
  const van = useRef<T.Group>(null),
    light = useRef<T.PointLight>(null);
  const signage = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#160f24";
    ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = "#f7e1af";
    ctx.font = "600 48px system-ui";
    ctx.fillText("↖   A1 – A3      |      ✈   Gates B   →", 52, 80);
    return new T.CanvasTexture(c);
  }, []);
  useEffect(() => () => signage.dispose(), [signage]);
  useFrame(() => {
    const t = frame.still ? 0 : frame.seconds;
    van.current!.position.x = ((t * 2.8 + 41) % 84) - 42;
    light.current!.position.x = 5 * Math.sin(t * 0.23);
  });
  return (
    <>
      <mesh geometry={lights}>
        <meshBasicMaterial color={[4, 2.4, 1.1]} />
      </mesh>
      <mesh geometry={ribs}>
        <meshStandardMaterial color="#4c3c56" metalness={0.47} />
      </mesh>
      <pointLight ref={light} position={[0, 6, 3]} intensity={48} distance={14} color="#cf9bff" />
      <mesh position={[8.8, 5.24, -4]}>
        <planeGeometry args={[6.4, 0.8]} />
        <meshBasicMaterial map={signage} toneMapped={false} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <group position={[side * 6.94, 0, -0.21]}>
            <mesh geometry={tub} castShadow>
              <meshStandardMaterial color="#bca89a" metalness={0.45} />
            </mesh>
            <mesh geometry={leaves}>
              <meshStandardMaterial color="#41745c" side={T.DoubleSide} />
            </mesh>
          </group>
          <group position={[side * 7.19, 0, 3.54]} rotation={[0, side * 0.6, 0]}>
            <RoundedBox args={[0.56, 0.78, 0.33]} position={[0, 0.46, 0]} radius={0.075} castShadow>
              <meshStandardMaterial
                color={side < 0 ? "#c07747" : "#773ea7"}
                metalness={0.48}
                roughness={0.36}
              />
            </RoundedBox>
            {[-1, 1].map((k) => (
              <group key={k}>
                <mesh position={[k * 0.121, 0.99, 0]}>
                  <cylinderGeometry args={[0.016, 0.016, 0.4, 8]} />
                  <meshStandardMaterial color="#ceccd4" />
                </mesh>
                <mesh position={[k * 0.19, 0.066, 0]}>
                  <sphereGeometry args={[0.071, 8, 6]} />
                  <meshStandardMaterial color="#231e2b" />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 1.18, 0]}>
              <boxGeometry args={[0.31, 0.056, 0.065]} />
              <meshStandardMaterial color="#241735" />
            </mesh>
          </group>
          <mesh position={[side * 1.4, 1.48, -4.38]} rotation={[-0.24, side * 0.37, 0]}>
            <boxGeometry args={[0.73, 0.46, 0.11]} />
            <meshStandardMaterial color="#161222" />
          </mesh>
          <mesh position={[side * 12, 4, -6.1]} rotation={[0, 0, -side * 0.47]}>
            <boxGeometry args={[0.21, 9.5, 0.21]} />
            <meshStandardMaterial color="#51485d" />
          </mesh>
        </group>
      ))}
      <group ref={van} position={[0, 0.4, -25]}>
        <RoundedBox args={[2.4, 0.97, 1.2]} radius={0.22}>
          <meshStandardMaterial color="#ebe3d9" />
        </RoundedBox>
        <mesh position={[0.39, 0.2, 0]}>
          <boxGeometry args={[1.35, 0.38, 1.23]} />
          <meshStandardMaterial color="#301e3d" />
        </mesh>
        <mesh position={[0, 0.55, 0]}>
          <sphereGeometry args={[0.11]} />
          <meshBasicMaterial color={[4, 1, 0]} />
        </mesh>
        {[-0.76, 0.76].map((x) => (
          <mesh key={x} position={[x, -0.45, 0.5]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.26, 0.26, 0.24, 12]} />
            <meshStandardMaterial color="#282133" />
          </mesh>
        ))}
      </group>
    </>
  );
}
