import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import type { AircraftCapacity, RoomPassenger } from "@flight404/game-types";
import { buildSeatLayout, getAvatar } from "@flight404/shared";
import * as THREE from "three";

interface CabinInteriorProps {
  capacity: AircraftCapacity;
  passengers: RoomPassenger[];
  myPlayerId?: string;
  selectedSeat: string | null;
  winningSeats: string[];
  revealMode?: boolean;
  emergency?: boolean;
  onSelectSeat?: (seat: string) => void;
}

/**
 * Interactive 3D Aircraft Cabin Interior.
 * Modular A B C — AISLE — D E F seating layout supporting 12/24/36/60/100 passengers.
 */
export function CabinInterior({
  capacity,
  passengers,
  myPlayerId,
  selectedSeat,
  winningSeats,
  revealMode = false,
  emergency = false,
  onSelectSeat,
}: CabinInteriorProps) {
  const layout = useMemo(() => buildSeatLayout(capacity), [capacity]);
  const rows = Math.ceil(capacity / 6);
  const cabinLength = Math.max(10, rows * 1.45 + 3.2);
  const lightGroupRef = useRef<THREE.Group>(null);
  const winSet = useMemo(() => new Set(winningSeats), [winningSeats]);

  const passengerBySeat = useMemo(() => {
    const map = new Map<string, RoomPassenger>();
    for (const p of passengers) {
      const s = p.currentSeat ?? p.finalSeat;
      if (s) map.set(s, p);
    }
    return map;
  }, [passengers]);

  useFrame((state) => {
    if (!lightGroupRef.current) return;
    const t = state.clock.elapsedTime;
    const flicker = emergency ? (Math.sin(t * 14) > 0 ? 1.8 : 0.35) : 1.0;
    lightGroupRef.current.children.forEach((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = revealMode ? 0.25 : flicker * 1.15;
      }
    });
  });

  const stripColor = emergency ? "#EF4444" : revealMode ? "#38BDF8" : "#E0F2FE";

  const colToX = (col: string): number => {
    switch (col) {
      case "A":
        return -2.55;
      case "B":
        return -1.78;
      case "C":
        return -1.01;
      case "D":
        return 1.01;
      case "E":
        return 1.78;
      case "F":
        return 2.55;
      default:
        return 0;
    }
  };

  return (
    <group name="flight404-cabin">
      {/* Cabin Floor & Illuminated Center Aisle */}
      <mesh receiveShadow position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.6, cabinLength]} />
        <meshStandardMaterial color={revealMode ? "#050B16" : "#0F1E36"} roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.1, cabinLength - 0.6]} />
        <meshStandardMaterial color="#162E52" roughness={0.75} />
      </mesh>
      {/* Aisle Floor Guide Strips */}
      {[-0.58, 0.58].map((x) => (
        <mesh key={x} position={[x, 0.025, 0]}>
          <boxGeometry args={[0.04, 0.01, cabinLength - 1]} />
          <meshStandardMaterial
            color={emergency ? "#EF4444" : "#38BDF8"}
            emissive={emergency ? "#EF4444" : "#38BDF8"}
            emissiveIntensity={emergency ? 2.4 : 0.9}
          />
        </mesh>
      ))}

      {/* Curved Cabin Side Walls (cut-open top for clear 3D camera overview) */}
      {[-3.25, 3.25].map((x, idx) => (
        <group key={x} position={[x, 1.45, 0]}>
          <mesh receiveShadow>
            <boxGeometry args={[0.18, 2.9, cabinLength]} />
            <meshStandardMaterial color={revealMode ? "#0A1426" : "#1E2F49"} roughness={0.65} />
          </mesh>
          {/* Overhead Luggage Bins */}
          <mesh position={[idx === 0 ? 0.8 : -0.8, 1.32, 0]}>
            <boxGeometry args={[1.55, 0.58, cabinLength - 0.8]} />
            <meshStandardMaterial color={revealMode ? "#0C182D" : "#263B59"} roughness={0.5} />
          </mesh>
          {/* Cabin Windows */}
          {Array.from({ length: rows }, (_, rIdx) => {
            const z = (rIdx - (rows - 1) / 2) * 1.45;
            return (
              <mesh key={rIdx} position={[idx === 0 ? 0.12 : -0.12, 0.05, z]}>
                <boxGeometry args={[0.04, 0.65, 0.42]} />
                <meshStandardMaterial
                  color={emergency ? "#7F1D1D" : "#7DD3FC"}
                  emissive={emergency ? "#EF4444" : "#38BDF8"}
                  emissiveIntensity={revealMode ? 0.12 : 0.55}
                />
              </mesh>
            );
          })}
        </group>
      ))}

      {/* Cockpit Bulkhead Wall */}
      <group position={[0, 1.5, -cabinLength / 2]}>
        <mesh>
          <boxGeometry args={[6.6, 3.0, 0.25]} />
          <meshStandardMaterial color="#0E1C33" roughness={0.55} />
        </mesh>
        {/* Cockpit Door */}
        <mesh position={[0, -0.3, 0.16]}>
          <boxGeometry args={[1.15, 2.25, 0.06]} />
          <meshStandardMaterial color="#1E293B" metalness={0.5} roughness={0.35} />
        </mesh>
        {/* Illuminated Seatbelt / Status Sign */}
        <mesh position={[0, 1.12, 0.18]}>
          <boxGeometry args={[1.9, 0.26, 0.05]} />
          <meshStandardMaterial
            color={emergency ? "#EF4444" : "#F59E0B"}
            emissive={emergency ? "#EF4444" : "#F59E0B"}
            emissiveIntensity={emergency ? 2.5 : 1.0}
          />
        </mesh>
      </group>

      {/* Recessed Ceiling LED Light Strips */}
      <group ref={lightGroupRef}>
        {[-1.55, 1.55].map((x) => (
          <mesh key={x} position={[x, 2.75, 0]}>
            <boxGeometry args={[0.14, 0.06, cabinLength - 1]} />
            <meshStandardMaterial color={stripColor} emissive={stripColor} emissiveIntensity={1.1} />
          </mesh>
        ))}
      </group>

      {/* Seats & Stylized Passenger Avatars */}
      {layout.map((seat) => {
        const x = colToX(seat.column);
        const z = (seat.row - 1 - (rows - 1) / 2) * 1.45;
        const occupant = passengerBySeat.get(seat.label);
        const isMine = occupant?.id === myPlayerId;
        const isSelected = selectedSeat === seat.label;
        const isWinner = revealMode && winSet.has(seat.label);
        const avatar = occupant ? getAvatar(occupant.avatarId) : null;

        let seatColor = "#1E3A5F";
        let emissive = "#000000";
        let emissiveIntensity = 0;

        if (isWinner) {
          seatColor = "#22C55E";
          emissive = "#22C55E";
          emissiveIntensity = 1.45;
        } else if (revealMode) {
          seatColor = occupant ? "#1E293B" : "#0B1220";
        } else if (isMine) {
          seatColor = "#38BDF8";
          emissive = "#0EA5E9";
          emissiveIntensity = 0.7;
        } else if (isSelected) {
          seatColor = "#F59E0B";
          emissive = "#F59E0B";
          emissiveIntensity = 0.65;
        } else if (occupant) {
          seatColor = "#2B4C7E";
        }

        return (
          <group
            key={seat.label}
            position={[x, 0, z]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectSeat?.(seat.label);
            }}
            onPointerOver={() => {
              if (onSelectSeat) document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              document.body.style.cursor = "default";
            }}
          >
            {/* Seat Base */}
            <mesh castShadow receiveShadow position={[0, 0.36, 0]}>
              <boxGeometry args={[0.62, 0.22, 0.62]} />
              <meshStandardMaterial
                color={seatColor}
                emissive={emissive}
                emissiveIntensity={emissiveIntensity}
                roughness={0.55}
              />
            </mesh>
            {/* Seat Backrest */}
            <mesh castShadow position={[0, 0.78, 0.24]} rotation={[0.1, 0, 0]}>
              <boxGeometry args={[0.62, 0.82, 0.14]} />
              <meshStandardMaterial
                color={seatColor}
                emissive={emissive}
                emissiveIntensity={emissiveIntensity}
                roughness={0.5}
              />
            </mesh>
            {/* Headrest */}
            <mesh position={[0, 1.24, 0.28]}>
              <boxGeometry args={[0.42, 0.2, 0.14]} />
              <meshStandardMaterial color={isWinner ? "#86EFAC" : isMine ? "#BAE6FD" : "#CBD5E1"} roughness={0.4} />
            </mesh>
            {/* Armrests */}
            {[-0.31, 0.31].map((ax) => (
              <mesh key={ax} position={[ax, 0.52, 0.04]}>
                <boxGeometry args={[0.07, 0.1, 0.5]} />
                <meshStandardMaterial color="#0F172A" roughness={0.5} />
              </mesh>
            ))}

            {/* Stylized Passenger Avatar when occupied */}
            {occupant && avatar && (
              <group position={[0, 0.56, 0.02]}>
                {/* Torso */}
                <mesh castShadow position={[0, 0.28, 0.04]}>
                  <capsuleGeometry args={[0.18, 0.26, 6, 12]} />
                  <meshStandardMaterial color={isWinner ? "#22C55E" : avatar.color} roughness={0.45} />
                </mesh>
                {/* Head */}
                <mesh castShadow position={[0, 0.7, 0.04]}>
                  <sphereGeometry args={[0.16, 14, 14]} />
                  <meshStandardMaterial color="#F1D6B8" roughness={0.5} />
                </mesh>
                {/* Label badge only for my seat, selected seat, winners, or smaller cabins */}
                {(isMine || isSelected || isWinner || capacity <= 24) && (
                  <Html position={[0, 1.15, 0]} center distanceFactor={14} style={{ pointerEvents: "none" }}>
                    <div
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold whitespace-nowrap border shadow ${
                        isWinner
                          ? "bg-[#22C55E] text-[#041409] border-white"
                          : isMine
                            ? "bg-[#38BDF8] text-[#04101f] border-white"
                            : isSelected
                              ? "bg-[#F59E0B] text-[#1c1002] border-white"
                              : "bg-[#080F1E]/85 text-slate-200 border-slate-600/60"
                      }`}
                    >
                      {seat.label} · {occupant.displayName.split(" ")[0]}
                    </div>
                  </Html>
                )}
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}
