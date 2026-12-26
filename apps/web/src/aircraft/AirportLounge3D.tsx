import { useEffect, useMemo } from "react";
import type { RoomPassenger } from "@flight404/game-types";
import { AircraftExterior } from "./AircraftExterior";
import { PassengerCharacter } from "./PassengerCharacter";
import { createFidsTexture, createGateSignTexture, getAirportFloorTexture } from "./aircraftTextures";

interface AirportLounge3DProps {
  flightNumber: string;
  gate: string;
  roomCode: string;
  capacity: number;
  survivorCount: number;
  passengers: RoomPassenger[];
  myPlayerId?: string;
  still?: boolean;
}

/**
 * Actual 3D Multiplayer Airport Boarding Lounge.
 * Features large glass terminal windows revealing the Flight 404 airliner outside,
 * gate signage, live FIDS departure display, airport seating, and animated 3D player characters.
 */
export function AirportLounge3D({
  flightNumber,
  gate,
  roomCode,
  capacity,
  survivorCount,
  passengers,
  myPlayerId,
  still,
}: AirportLounge3DProps) {
  const floorTex = useMemo(() => getAirportFloorTexture(), []);
  const gateTex = useMemo(() => createGateSignTexture(gate, flightNumber), [gate, flightNumber]);
  const fidsTex = useMemo(
    () =>
      createFidsTexture({
        flightNumber,
        roomCode,
        passengerCount: passengers.length,
        capacity,
        survivorCount,
        gate,
      }),
    [flightNumber, roomCode, passengers.length, capacity, survivorCount, gate],
  );

  useEffect(() => () => gateTex.dispose(), [gateTex]);
  useEffect(() => () => fidsTex.dispose(), [fidsTex]);

  // Deterministic lounge positions so characters stand cleanly in groups around the gate
  const charSpots = useMemo(() => {
    const spots: Array<{ x: number; z: number; rotY: number }> = [];
    for (let i = 0; i < 16; i++) {
      const col = [3, 4, 2, 5, 1, 6, 0, 7][i % 8];
      const row = Math.floor(i / 8);
      const x = -5.6 + col * 1.6 + Math.sin(i * 2.1) * 0.35;
      const z = 1 + row * 2.1 + Math.cos(i * 1.7) * 0.35;
      const rotY = i % 3 === 2 ? -1.2 : Math.atan2(-x, -10 - z) + Math.sin(i) * 0.65;
      spots.push({ x, z, rotY });
    }
    return spots;
  }, []);

  return (
    <group name="flight404-airport-lounge">
      {/* Terminal Floor (polished terrazzo tiles) */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 4]}>
        <planeGeometry args={[36, 26]} />
        <meshStandardMaterial map={floorTex} roughness={0.28} metalness={0.22} envMapIntensity={1.1} />
      </mesh>

      {/* Ceiling Structural Canopy + Warm Linear Lights */}
      <mesh position={[0, 8.2, 4]}>
        <boxGeometry args={[36, 0.4, 26]} />
        <meshStandardMaterial color="#0F1C30" roughness={0.7} />
      </mesh>
      {[-9, -3, 3, 9].map((x) => (
        <mesh key={x} position={[x, 7.9, 4]}>
          <boxGeometry args={[0.35, 0.08, 22]} />
          <meshStandardMaterial color="#E0F2FE" emissive="#BAE6FD" emissiveIntensity={1.4} />
        </mesh>
      ))}

      {/* Giant Steel Mullions Framing Floor-to-Ceiling Terminal Glass */}
      {[-12, -6, 0, 6, 12].map((x) => (
        <mesh key={x} castShadow position={[x, 4.1, -6.2]}>
          <boxGeometry args={[0.38, 8.2, 0.55]} />
          <meshStandardMaterial color="#1E293B" metalness={0.75} roughness={0.32} />
        </mesh>
      ))}
      <mesh position={[0, 4.2, -6.2]}>
        <boxGeometry args={[34, 0.25, 0.4]} />
        <meshStandardMaterial color="#1E293B" metalness={0.75} roughness={0.32} />
      </mesh>
      {/* Subtle Tinted Glass Panes */}
      <mesh position={[0, 4.1, -6.25]}>
        <planeGeometry args={[34, 8.1]} />
        <meshStandardMaterial color="#7DD3FC" transparent opacity={0.11} roughness={0.08} metalness={0.9} />
      </mesh>

      {/* Gate Boarding Desk & Overhead Gate Sign */}
      <group position={[0, 0, -4.2]}>
        <mesh castShadow receiveShadow position={[0, 0.58, 0]}>
          <boxGeometry args={[4.8, 1.16, 1.1]} />
          <meshStandardMaterial color="#14243D" roughness={0.4} metalness={0.3} />
        </mesh>
        <mesh position={[0, 1.18, 0]}>
          <boxGeometry args={[5.0, 0.08, 1.25]} />
          <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={0.45} />
        </mesh>
        {/* Overhead Hanging Gate Sign */}
        <mesh position={[0, 5.5, 0]}>
          <boxGeometry args={[6.4, 1.6, 0.2]} />
          <meshBasicMaterial map={gateTex} />
        </mesh>
        {/* Hanging Rods */}
        {[-2.4, 2.4].map((rx) => (
          <mesh key={rx} position={[rx, 6.9, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 2.4, 8]} />
            <meshStandardMaterial color="#64748B" metalness={0.8} roughness={0.25} />
          </mesh>
        ))}
      </group>

      {/* Digital Flight Information Display Board (FIDS) */}
      <group position={[-8.1, 3.15, -1.6]} rotation={[0, 0.45, 0]}>
        <mesh>
          <boxGeometry args={[4.4, 2.4, 0.18]} />
          <meshStandardMaterial color="#0F172A" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.1]}>
          <planeGeometry args={[4.2, 2.1]} />
          <meshBasicMaterial map={fidsTex} />
        </mesh>
        <mesh position={[0, -1.9, 0]}>
          <cylinderGeometry args={[0.12, 0.16, 1.9, 10]} />
          <meshStandardMaterial color="#334155" metalness={0.7} />
        </mesh>
      </group>

      {/* Terminal Seating Rows */}
      {[-9.2, 9.2].map((benchX) =>
        [1.2, 4.4].map((benchZ) => (
          <group key={`${benchX}_${benchZ}`} position={[benchX, 0, benchZ]}>
            {/* Metal Beam */}
            <mesh position={[0, 0.36, 0]}>
              <boxGeometry args={[3.4, 0.08, 0.12]} />
              <meshStandardMaterial color="#64748B" metalness={0.85} roughness={0.25} />
            </mesh>
            {[-1.15, 0, 1.15].map((sx) => (
              <group key={sx} position={[sx, 0, 0]}>
                <mesh castShadow position={[0, 0.46, 0]}>
                  <boxGeometry args={[0.66, 0.1, 0.56]} />
                  <meshStandardMaterial color="#1E3A5F" roughness={0.65} />
                </mesh>
                <mesh castShadow position={[0, 0.78, -0.24]}>
                  <boxGeometry args={[0.66, 0.62, 0.1]} />
                  <meshStandardMaterial color="#1E3A5F" roughness={0.65} />
                </mesh>
              </group>
            ))}
          </group>
        )),
      )}

      {/* Exterior Tarmac Apron visible right through the glass */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.35, -36]}>
        <planeGeometry args={[180, 70]} />
        <meshStandardMaterial color="#182230" roughness={0.92} />
      </mesh>
      {/* Exterior Apron Floodlights */}
      {[-14, 14].map((lx) => (
        <mesh key={lx} position={[lx, 2.2, -16]}>
          <sphereGeometry args={[0.35, 10, 10]} />
          <meshStandardMaterial color="#FDE68A" emissive="#F59E0B" emissiveIntensity={2.5} />
        </mesh>
      ))}
      {/* Jet Bridge leading out to aircraft */}
      <mesh position={[6.7, 1.45, -14.5]} rotation={[0, 0.4, 0]}>
        <boxGeometry args={[1.9, 1.95, 14.5]} />
        <meshStandardMaterial color="#475569" roughness={0.55} />
      </mesh>

      {/* Real Parked Flight 404 Airliner visible outside the window! */}
      <group position={[-4, 2.3, -20]} rotation={[0, 1.23, 0]} scale={[1.05, 1.05, 1.05]}>
        <AircraftExterior gearExtended={1} engineRpm={still ? 0 : 0.18} landingLights />
      </group>

      {/* Bound animated characters to sixteen, prioritizing the local player. */}
      {[...passengers]
        .sort((a, b) => Number(b.id === myPlayerId) - Number(a.id === myPlayerId))
        .slice(0, 16)
        .map((p, idx) => {
          const spot = charSpots[idx % charSpots.length];
          const isMe = p.id === myPlayerId;
          return (
            <group key={p.id} position={[spot.x, 0, spot.z]} rotation={[0, spot.rotY, 0]}>
              <PassengerCharacter
                still={still}
                showTag={isMe || p.isHost || passengers.length < 7}
                avatarId={p.avatarId}
                name={p.displayName}
                mood="idle"
                phaseOffset={idx * 0.9}
                tagAccent={isMe ? "me" : p.isHost ? "host" : "default"}
              />
            </group>
          );
        })}
    </group>
  );
}
