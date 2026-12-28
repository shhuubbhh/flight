import { useFrame } from "@react-three/fiber";
import type { Frame } from "../scenes/timeline";
import { useLayoutEffect, useMemo, useRef } from "react";
import { Html, RoundedBox } from "@react-three/drei";
import type { AircraftCapacity, RoomPassenger } from "@flight404/game-types";
import { buildSeatLayout, getAvatar } from "@flight404/shared";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

interface CabinInteriorProps {
  capacity: AircraftCapacity;
  passengers: RoomPassenger[];
  myPlayerId?: string;
  selectedSeat: string | null;
  winningSeats: string[];
  revealMode?: boolean;
  active?: boolean;
  enclosed?: boolean;
  pov?: boolean;
  reaction?: Frame;
  onSelectSeat?: (seat: string) => void;
}

export const seatColumn = (label: string) =>
  [-2.55, -1.75, -0.95, 0.95, 1.75, 2.55]["ABCDEF".indexOf(label.slice(-1))];
export const seatRow = (row: number, rows: number) => (row - (rows + 1) / 2) * 1.45;

function cushion(w: number, h: number, d: number, y: number, z: number, x = 0) {
  return new RoundedBoxGeometry(w, h, d, 1, 0.055).translate(x, y, z);
}
const seat = mergeGeometries([
  cushion(0.68, 0.2, 0.73, 0.49, 0),
  cushion(0.68, 0.84, 0.17, 0.95, 0.27).rotateX(0.075),
  cushion(0.57, 0.245, 0.22, 1.38, 0.37),
  cushion(0.39, 0.44, 0.38, 0.23, 0.06),
]);
const trim = mergeGeometries([
  cushion(0.065, 0.115, 0.66, 0.76, 0, -0.352),
  cushion(0.065, 0.115, 0.66, 0.76, 0, 0.352),
  cushion(0.5, 0.25, 0.045, 0.95, 0.45),
  cushion(0.4, 0.14, 0.045, 1.42, 0.48),
]);
const jacket = mergeGeometries([
  cushion(0.42, 0.57, 0.35, 0.89, -0.01),
  ...[-0.24, 0.24].map((x) => cushion(0.12, 0.34, 0.24, 0.94, -0.04, x)),
]);
const head = new T.SphereGeometry(0.174, 12, 10).translate(0, 1.315, -0.035);
const hair = new T.SphereGeometry(0.182, 12, 6, 0, Math.PI * 2, 0, 1.38).translate(0, 1.33, -0.015);
const hit = new T.BoxGeometry(0.78, 1.5, 1.3).translate(0, 0.77, 0);

type Instance = { label: string; x: number; z: number; color: string; person?: RoomPassenger };
function Batch({
  geometry,
  list,
  color,
  onPick,
  reaction,
}: {
  geometry: T.BufferGeometry;
  list: Instance[];
  color: (item: Instance) => string;
  reaction?: Frame;
  onPick?: (seat: string) => void;
}) {
  const ref = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    list.forEach((item, i) => {
      mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(item.x, 0, item.z));
      mesh.setColorAt(i, new T.Color(color(item)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [list, color]);
  const move = useMemo(() => new T.Matrix4(), []);
  useFrame(() => {
    if (!reaction || reaction.seconds < 1.8 || reaction.seconds > 2.8) return;
    const mesh = ref.current!;
    for (let i = 0; i < list.length; i++) {
      const pitch = -0.26 - 0.12 * Math.sin(reaction.seconds * 7 + i);
      move.makeRotationX(pitch);
      move.setPosition(list[i].x, 0.65 * (1 - Math.cos(pitch)), list[i].z - 0.65 * Math.sin(pitch));
      mesh.setMatrixAt(i, move);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, undefined, list.length]}
      castShadow={geometry === seat}
      onClick={
        onPick
          ? (e) => {
              e.stopPropagation();
              if (e.instanceId !== undefined) onPick(list[e.instanceId].label);
            }
          : undefined
      }
    >
      {geometry === hit ? <meshBasicMaterial visible={false} /> : <meshStandardMaterial roughness={0.74} />}
    </instancedMesh>
  );
}

function cabinDisplay() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const sky = ctx.createLinearGradient(0, 0, 512, 256);
  sky.addColorStop(0, "#160d2b");
  sky.addColorStop(1, "#542895");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = "#c4b5fd";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(44, 162);
  ctx.quadraticCurveTo(265, 10, 462, 162);
  ctx.stroke();
  for (const x of [44, 462]) {
    ctx.beginPath();
    ctx.arc(x, 162, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#ffc56c";
    ctx.fill();
  }
  ctx.font = "bold 27px sans-serif";
  ctx.fillStyle = "#eef8ff";
  ctx.fillText("FLIGHT 404", 32, 48);
  ctx.font = "bold 19px monospace";
  ctx.fillText("PLEASE KEEP YOUR SEAT BELT FASTENED", 38, 222);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function CabinScreens() {
  const map = useMemo(cabinDisplay, []);
  useLayoutEffect(() => () => map.dispose(), [map]);
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 1.87, 1.42, 0.11]}>
          <RoundedBox args={[1.64, 0.86, 0.105]} radius={0.05}>
            <meshStandardMaterial color="#0e1523" />
          </RoundedBox>
          <mesh position={[0, 0, 0.055]}>
            <planeGeometry args={[1.53, 0.755]} />
            <meshBasicMaterial map={map} />
          </mesh>
        </group>
      ))}
    </>
  );
}

export function CabinInterior({
  capacity,
  passengers,
  myPlayerId,
  selectedSeat,
  winningSeats,
  revealMode,
  active = true,
  onSelectSeat,
  enclosed,
  pov,
  reaction,
}: CabinInteriorProps) {
  const rows = Math.ceil(capacity / 6),
    length = rows * 1.45 + 3.5;
  const seats = useMemo(() => {
    const bySeat = new Map(passengers.map((p) => [p.currentSeat ?? p.finalSeat, p]));
    return buildSeatLayout(capacity).map(({ row, label }) => {
      const person = bySeat.get(label);
      const color =
        revealMode && winningSeats.includes(label)
          ? "#19ed92"
          : label === selectedSeat
            ? "#ffac26"
            : person && person.id === myPlayerId
              ? "#c4b5fd"
              : person
                ? "#663fb1"
                : "#392e4e";
      return { label, x: seatColumn(label), z: seatRow(row, rows), person, color };
    });
  }, [capacity, passengers, selectedSeat, winningSeats, revealMode, myPlayerId, rows]);
  const occupied = seats.filter((s) => s.person && !(pov && s.person.id === myPlayerId));
  return (
    <group>
      {reaction && (
        <pointLight color="#ff365e" position={[0, 2.42, rows * 0.625]} intensity={26} distance={8} />
      )}
      <group position={[0, 0, -length / 2]}>
        <CabinScreens />
      </group>
      <mesh receiveShadow position={[0, -0.08, 0]}>
        <boxGeometry args={[6.55, 0.16, length]} />
        <meshStandardMaterial color="#211632" />
      </mesh>
      <mesh position={[0, 1.5, -length / 2]}>
        <boxGeometry args={[6.6, 3, 0.17]} />
        <meshStandardMaterial color="#adbccd" />
      </mesh>
      <mesh position={[0, 1.21, -length / 2 + 0.1]}>
        <boxGeometry args={[1.32, 2.42, 0.12]} />
        <meshStandardMaterial color="#364259" />
      </mesh>
      <mesh position={[0, 2.23, -length / 2 + 0.19]}>
        <boxGeometry args={[0.53, 0.07, 0.05]} />
        <meshBasicMaterial color="#ffd68b" />
      </mesh>
      {enclosed && (
        <mesh position={[0, 2.88, 0]}>
          <boxGeometry args={[6.8, 0.18, length]} />
          <meshStandardMaterial color="#e2ebff" />
        </mesh>
      )}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 0.49, 0.01, 0]}>
            <boxGeometry args={[0.028, 0.025, length]} />
            <meshBasicMaterial color="#b99dfc" />
          </mesh>
          <mesh position={[side * 3.24, 0.46, 0]}>
            <boxGeometry args={[0.16, 0.94, length]} />
            <meshStandardMaterial color="#b2c3da" />
          </mesh>
          {Array.from({ length: rows + 1 }, (_, i) => (
            <mesh key={i} position={[side * 3.24, 1.44, (i - rows / 2) * 1.45]}>
              <boxGeometry args={[0.16, 1.1, 0.85]} />
              <meshStandardMaterial color="#cfdcec" />
            </mesh>
          ))}
          {enclosed && (
            <>
              <mesh position={[side * 3.23, 1.42, -length / 2 + 0.82]}>
                <boxGeometry args={[0.17, 1.1, 1.65]} />
                <meshStandardMaterial color="#cfdcec" />
              </mesh>
              {Array.from({ length: rows }, (_, i) => (
                <mesh
                  key={i}
                  position={[side * 3.17, 1.453, seatRow(i + 1, rows)]}
                  rotation={[0, Math.PI / 2, 0]}
                  scale={[1, 1.41, 1]}
                >
                  <torusGeometry args={[0.332, 0.096, 8, 22]} />
                  <meshStandardMaterial color="#e0e8f3" />
                </mesh>
              ))}
              <mesh position={[side * 3.24, 2.36, 0]}>
                <boxGeometry args={[0.17, 0.91, length]} />
                <meshStandardMaterial color="#cfdcec" />
              </mesh>
              <RoundedBox
                args={[2.21, 0.59, length]}
                radius={0.18}
                smoothness={2}
                position={[side * 2.09, 2.51, 0]}
                rotation={[0, 0, -side * 0.11]}
              >
                <meshStandardMaterial color="#d1ddec" />
              </RoundedBox>
              <mesh position={[side * 0.89, 2.68, 0]}>
                <boxGeometry args={[0.13, 0.08, length]} />
                <meshBasicMaterial color={reaction ? "#ff365e" : "#e9d5ff"} />
              </mesh>
            </>
          )}
        </group>
      ))}
      <Batch geometry={seat} list={seats} color={(s) => s.color} />
      <Batch geometry={trim} list={seats} color={() => "#afc1d6"} />
      <Batch
        geometry={jacket}
        reaction={reaction}
        list={occupied}
        color={(s) => getAvatar(s.person!.avatarId).color}
      />
      <Batch
        geometry={head}
        reaction={reaction}
        list={occupied}
        color={(s) => ["#f1c499", "#925c42", "#ce9068"][s.person!.displayName.length % 3]}
      />
      <Batch geometry={hair} reaction={reaction} list={occupied} color={() => "#2e2130"} />
      {active && !enclosed && (
        <>
          <Batch
            geometry={hit}
            list={occupied.filter((s) => s.person!.id !== myPlayerId)}
            color={() => "#fff"}
            onPick={onSelectSeat}
          />
          {occupied
            .filter(
              (s) =>
                s.person!.id === myPlayerId ||
                s.label === selectedSeat ||
                winningSeats.includes(s.label) ||
                occupied.length <= 16,
            )
            .map((s) => (
              <Html
                key={s.label}
                center
                position={[s.x, 1.56, s.z]}
                zIndexRange={[7, 1]}
                style={{ pointerEvents: "none" }}
              >
                <span
                  className="rounded px-1 font-mono font-semibold text-[10px] text-white bg-slate-950/85 border"
                  style={{ borderColor: s.color }}
                >
                  {s.person!.id === myPlayerId ? "YOU" : s.label}
                </span>
              </Html>
            ))}
        </>
      )}
    </group>
  );
}

export function FlightDeck() {
  return (
    <group>
      <mesh position={[0, -0.33, 1.49]} rotation={[0.18, 0, 0]}>
        <boxGeometry args={[3.45, 0.89, 0.5]} />
        <meshStandardMaterial color="#261d37" />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 0.78, 0.68, 1.5]} rotation={[0, 0, -side * 0.23]}>
            <boxGeometry args={[0.085, 1.8, 0.14]} />
            <meshStandardMaterial color="#302742" />
          </mesh>
          <mesh position={[side * 0.29, -0.02, 1.18]}>
            <boxGeometry args={[0.5, 0.22, 0.05]} />
            <meshBasicMaterial color="#04111d" />
          </mesh>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={i} position={[side * (0.2 + i * 0.056), 0.051, 1.145]}>
              <boxGeometry args={[0.032, 0.013, 0.01]} />
              <meshBasicMaterial color={i < 2 ? "#c4b5fd" : "#efbc74"} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 0.75, 1.58]}>
        <boxGeometry args={[0.048, 1.6, 0.12]} />
        <meshStandardMaterial color="#241933" />
      </mesh>
    </group>
  );
}
