import { useMemo, useRef, useEffect, useLayoutEffect } from "react";
import { useFrame } from "@react-three/fiber";
import type { RoomPassenger } from "@flight404/game-types";
import { getAvatar } from "@flight404/shared";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { loft } from "./airframe";
import { getSoftCloudTexture } from "./aircraftTextures";
import { ease, type Frame } from "../scenes/timeline";

// Each profile follows the body centreline. Local +Z faces the camera.
const body = (profile: number[][], depth = 1) =>
  loft(profile, 16)
    .rotateX(-Math.PI / 2)
    .scale(1, 1, depth);
const oval = (x: number, y: number, z: number, w: number, h: number, d: number) =>
  new T.SphereGeometry(1, 12, 8).scale(w, h, d).translate(x, y, z);
const pair = (g: T.BufferGeometry, x: number) =>
  mergeGeometries([g.clone().translate(-x, 0, 0), g.translate(x, 0, 0)]);
const pieces = [
  body(
    [
      [0.79, 0],
      [0.8, 0.199],
      [0.86, 0.214],
      [1.04, 0.172],
      [1.26, 0.216],
      [1.335, 0.227],
      [1.38, 0.17],
      [1.4, 0.077],
    ],
    0.72,
  ),
  body(
    [
      [-0.58, 0],
      [-0.57, 0.064],
      [-0.49, 0.063],
      [-0.29, 0.08, 0.025],
      [-0.12, 0.087],
      [0, 0.087],
      [0.06, 0.038],
      [0.07, 0],
    ],
    0.98,
  ),
  oval(0, -0.61, 0, 0.052, 0.089, 0.062),
  body(
    [
      [0.08, 0.06],
      [0.15, 0.079],
      [0.43, 0.075],
      [0.53, 0.087],
      [0.75, 0.108],
      [0.875, 0.107],
      [0.91, 0],
    ],
    1.14,
  ),
  oval(0, 0.064, 0.047, 0.084, 0.065, 0.151),
  mergeGeometries([
    body(
      [
        [-0.21, 0.074],
        [-0.13, 0.071],
        [-0.105, 0.109],
        [-0.04, 0.142],
        [0.055, 0.158],
        [0.134, 0.139],
        [0.186, 0.069],
        [0.195, 0],
      ],
      0.99,
    ),
    pair(oval(0, 0, 0, 0.034, 0.048, 0.03), 0.144),
    oval(0, -0.015, 0.146, 0.024, 0.029, 0.021),
  ]),
  mergeGeometries([
    oval(0, 0.104, -0.025, 0.172, 0.128, 0.162),
    oval(-0.059, 0.108, 0.084, 0.111, 0.062, 0.078).rotateZ(0.24),
    oval(0.09, 0.09, 0.082, 0.077, 0.068, 0.071),
  ]),
  mergeGeometries([
    pair(oval(0, 0.02, 0.14, 0.015, 0.022, 0.012), 0.058),
    pair(oval(0, 0.062, 0.137, 0.032, 0.008, 0.01), 0.058),
    oval(0, -0.062, 0.135, 0.032, 0.006, 0.008),
  ]),
  body(
    [
      [1.31, 0.119],
      [1.36, 0.159],
      [1.426, 0.127],
      [1.432, 0.075],
    ],
    0.94,
  ),
  oval(0, 0.122, -0.129, 0.106, 0.115, 0.115),
  oval(0, 1.086, -0.161, 0.177, 0.266, 0.114),
  new T.PlaneGeometry(1.3, 0.85).rotateX(-Math.PI / 2),
  new T.PlaneGeometry(1, 1),
];
const sizes = [1, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1];
function atlas(people: RoomPassenger[], me?: string) {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 64 * Math.max(1, Math.ceil(people.length / 8));
  const ctx = c.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 30px system-ui";
  people.forEach((p, i) => {
    const x = (i % 8) * 256 + 128,
      y = Math.floor(i / 8) * 64 + 32;
    const text = (p.isHost ? "♛ " : "") + p.displayName;
    const w = Math.min(248, ctx.measureText(text).width + 39);
    ctx.fillStyle = p.id === me ? "#e9d5ff" : p.isHost ? "#ffe4b3" : "#160d2beb";
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 25, w, 50, 24);
    ctx.fill();
    ctx.fillStyle = p.id === me || p.isHost ? "#211334" : "#f8f7ff";
    ctx.fillText(text, x, y, 222);
  });
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function Passengers({
  passengers,
  me,
  frame,
}: {
  passengers: RoomPassenger[];
  me?: string;
  frame: Frame;
}) {
  const meshes = useRef<T.InstancedMesh[]>([]);
  const entered = useRef(new Map<string, number>());
  const hover = useRef(-1);
  const people = useMemo(
    () =>
      [...passengers].sort(
        (a, b) => Number(b.id === me) - Number(a.id === me) || Number(b.isHost) - Number(a.isHost),
      ),
    [passengers, me],
  );
  const labels = useMemo(() => atlas(people, me), [people, me]);
  useEffect(() => () => labels.dispose(), [labels]);
  const dummy = useMemo(() => new T.Object3D(), []);
  const part = useMemo(() => new T.Object3D(), []);
  const crowd = people.length > 18;
  const spots = useMemo(
    () =>
      people.map((p, i) => {
        let n = 439;
        for (const c of p.id + p.avatarId) n = (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0;
        const cols = crowd ? 12 : 6,
          row = Math.floor(i / cols);
        const col = ((i % cols) >> 1) * (i % 2 ? 1 : -1) + (i % 2 ? 0.5 : -0.5);
        const x = col * (crowd ? 1.07 : 1.84) + 0.21 * Math.sin(i * 7.7) + (crowd ? 0.3 : 0.58) * (row % 2);
        const z =
          (crowd ? 5.38 : 3.16) -
          row * (crowd ? 0.91 : 2.24) +
          (crowd ? 0.145 : 0.53) * Math.cos(i * 3.9) -
          (!crowd && i % 3 === 2 ? 0.61 : 0);
        const skin = ["#ffdab6", "#bd8059", "#9b6248", "#754636", "#dfa880"][n % 5];
        const hair = ["#211823", "#593942", "#3e2724", "#b48255", "#322c42"][((n >> 4) & 255) % 5];
        const shirt = new T.Color(getAvatar(p.avatarId).color)
          .lerp(new T.Color("#654392"), 0.27)
          .offsetHSL(((n % 37) - 18) * 0.002, -0.12, 0);
        return {
          x,
          z,
          rot: -Math.sign(x) * (0.28 + (n % 17) * 0.041),
          height: 0.92 + (n % 19) * 0.008,
          seed: n % 531,
          colors: [
            shirt,
            shirt,
            skin,
            "#302940",
            "#211a27",
            skin,
            hair,
            "#251522",
            "#efdbcd",
            hair,
            "#493555",
          ],
        };
      }),
    [people, crowd],
  );
  useLayoutEffect(() => {
    const ids = new Set(people.map((p) => p.id));
    for (const id of entered.current.keys()) if (!ids.has(id)) entered.current.delete(id);
    spots.forEach((s, i) => {
      if (!entered.current.has(people[i].id)) entered.current.set(people[i].id, frame.seconds);
      s.colors.forEach((c, j) => {
        const mesh = meshes.current[j];
        if (i * sizes[j] >= mesh.count) return;
        for (let k = 0; k < sizes[j]; k++) mesh.setColorAt(i * sizes[j] + k, new T.Color(c));
        mesh.instanceColor!.needsUpdate = true;
      });
    });
  }, [spots, people, frame]);
  useFrame(({ camera }) => {
    const t = frame.still ? 0 : frame.seconds;
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i],
        a = s.seed + t,
        enter = frame.still ? 1 : ease(0, 1.12, t - entered.current.get(people[i].id)!);
      const walk = (1 - enter) * Math.sin(enter * 12.57),
        breath = 0.009 * Math.sin(a * 1.83);
      const wave = ease(0, 0.65, Math.max(0, 1 - Math.abs((a % 13) - 6)));
      dummy.position.set(s.x, 0, s.z - (1 - enter) * (crowd ? 0.35 : 1.65));
      dummy.rotation.set(0, s.rot + 0.07 * Math.sin(a * 0.77), 0);
      dummy.scale.setScalar(s.height);
      dummy.updateMatrix();
      for (let j = 0; j < pieces.length; j++) {
        const mesh = meshes.current[j];
        if (crowd && i > 35 && j === 7) continue;
        for (let k = 0; k < sizes[j]; k++) {
          const side = k ? 1 : -1;
          part.position.set(0, breath, 0);
          part.rotation.set(0, 0, 0);
          part.scale.setScalar(1);
          if (j === 1 || j === 2) {
            const angle =
              -0.13 + walk * side * 0.45 + 0.09 * Math.sin(a * 1.8) * side - (k ? wave * 2.38 : 0);
            part.rotation.set(angle, 0, side * 0.13);
            part.position.set(side * 0.217, 1.314 + breath, 0);
          } else if (j === 3 || j === 4) {
            part.position.set(
              side * 0.103,
              j === 3 ? 0 : Math.max(0, walk * side) * 0.16,
              0.045 * side + walk * side * (j === 3 ? 0.14 : 0.28),
            );
          } else if (j >= 5 && j <= 9 && j !== 8) {
            part.position.y += 1.545;
            part.rotation.y = 0.31 * Math.sin(a * 0.89);
            part.rotation.x = -0.08 + 0.085 * Math.sin(a * 1.12);
            if (j === 9) part.scale.setScalar(s.seed % 3 === 1 ? 1 : 0.001);
          } else if (j === 11) part.position.y = 0.009;
          if (j === 12) {
            const labelY = crowd ? s.height * 1.78 + 0.265 : 2.1 + Math.floor(i / 6) * 0.39;
            part.position.set(s.x, labelY, dummy.position.z);
            part.quaternion.copy(camera.quaternion);
            const large = !crowd || i === 0 || people[i].isHost || hover.current === i;
            part.scale.set(large ? 1.86 : 1.02, large ? 0.465 : 0.255, 1);
            if (crowd && !large) part.scale.setScalar(0.0001);
          }
          part.updateMatrix();
          if (j !== 12) part.matrix.premultiply(dummy.matrix);
          mesh.setMatrixAt(i * sizes[j] + k, part.matrix);
        }
      }
    }
    for (const mesh of meshes.current) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group>
      {pieces.map((g, j) => (
        <instancedMesh
          key={j}
          ref={(m) => {
            if (m) meshes.current[j] = m;
          }}
          args={[g, undefined, j === 7 && crowd ? Math.min(36, people.length) : people.length * sizes[j]]}
          frustumCulled={false}
          castShadow={j === 0 || j === 5 || j === 3}
          onPointerDown={
            j === 0 && crowd
              ? (e) => {
                  hover.current = e.instanceId ?? -1;
                }
              : undefined
          }
          onPointerMove={
            j === 0 && crowd
              ? (e) => {
                  hover.current = e.instanceId ?? -1;
                }
              : undefined
          }
          onPointerOut={
            j === 0 && crowd
              ? () => {
                  hover.current = -1;
                }
              : undefined
          }
        >
          {j === 11 ? (
            <meshBasicMaterial
              transparent
              opacity={0.74}
              depthWrite={false}
              map={getSoftCloudTexture()}
              color="#130923"
            />
          ) : j === 12 ? (
            <meshBasicMaterial
              key={labels.uuid}
              map={labels}
              transparent
              depthWrite={false}
              toneMapped={false}
              customProgramCacheKey={() => "atlas" + labels.image.height}
              onBeforeCompile={(shader) => {
                shader.vertexShader = shader.vertexShader.replace(
                  "#include <uv_vertex>",
                  `#include <uv_vertex>
 vMapUv=(uv+vec2(float(gl_InstanceID%8),float(${labels.image.height / 64 - 1}-gl_InstanceID/8)))/vec2(8.,${labels.image.height / 64}.);`,
                );
              }}
            />
          ) : (
            <meshStandardMaterial roughness={0.72} />
          )}
        </instancedMesh>
      ))}
    </group>
  );
}
