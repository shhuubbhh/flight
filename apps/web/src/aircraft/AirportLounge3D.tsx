import { useEffect, useMemo } from "react";
import type { RoomPassenger } from "@flight404/game-types";
import { AircraftExterior } from "./AircraftExterior";
import { Passengers } from "./PassengerCharacter";
import { createFidsTexture, createGateSignTexture, getAirportFloorTexture } from "./aircraftTextures";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { TerminalDetails } from "./TerminalDetails";
import type { Frame } from "../scenes/timeline";
import { MeshReflectorMaterial, RoundedBox } from "@react-three/drei";

interface AirportLounge3DProps {
  flightNumber: string;
  gate: string;
  roomCode: string;
  capacity: number;
  survivorCount: number;
  passengers: RoomPassenger[];
  myPlayerId?: string;
  frame: Frame;
  high: boolean;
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
  frame,
  high,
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

  const page = useRef(-1);
  useFrame(() => {
    const current = frame.still ? 0 : Math.floor(frame.seconds / 5) % 2;
    if (page.current === current) return;
    page.current = current;
    const context = (fidsTex.image as HTMLCanvasElement).getContext("2d")!;
    context.fillStyle = "#120b21";
    context.fillRect(30, 26, 952, 58);
    context.fillStyle = "#c4b5fd";
    context.font = "bold 34px system-ui";
    context.fillText(
      current ? "NOW BOARDING    /    " + flightNumber : "DEPARTURES    /    FLIGHT INFORMATION",
      44,
      69,
      935,
    );
    fidsTex.needsUpdate = true;
  });
  useEffect(() => () => gateTex.dispose(), [gateTex]);
  useEffect(() => () => fidsTex.dispose(), [fidsTex]);

  return (
    <group name="flight404-airport-lounge">
      {/* Terminal Floor (polished terrazzo tiles) */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 14]}>
        <planeGeometry args={[36, 46]} />
        {high ? (
          <MeshReflectorMaterial
            resolution={512}
            blur={[180, 48]}
            mirror={0.23}
            mixBlur={0.8}
            mixStrength={1.8}
            map={floorTex}
            roughness={0.37}
            metalness={0.28}
          />
        ) : (
          <meshStandardMaterial map={floorTex} roughness={0.28} metalness={0.22} envMapIntensity={1.1} />
        )}
      </mesh>

      {/* Ceiling Structural Canopy + Warm Linear Lights */}
      <mesh position={[0, 8.2, 14]}>
        <boxGeometry args={[36, 0.4, 46]} />
        <meshStandardMaterial color="#271632" roughness={0.7} />
      </mesh>
      {[-10, -7, -4, -1, 1, 4, 7, 10].map((x) => (
        <mesh key={x} position={[x, 7.55, 14]}>
          <boxGeometry args={[0.114, 0.08, 42]} />
          <meshStandardMaterial color="#EDD3FF" emissive="#B590FF" emissiveIntensity={1.4} />
        </mesh>
      ))}

      {/* Giant Steel Mullions Framing Floor-to-Ceiling Terminal Glass */}
      {[-15, -9, -4.95, 4.86, 11, 16].map((x) => (
        <mesh key={x} castShadow position={[x, 4.1, -6.2]}>
          <boxGeometry args={[0.17, 8.2, 0.55]} />
          <meshStandardMaterial color="#372942" metalness={0.75} roughness={0.32} />
        </mesh>
      ))}
      <mesh position={[0, 6.48, -6.2]}>
        <boxGeometry args={[34, 0.12, 0.4]} />
        <meshStandardMaterial color="#372942" metalness={0.75} roughness={0.32} />
      </mesh>
      {/* Subtle Tinted Glass Panes */}
      <mesh position={[0, 4.1, -6.25]}>
        <planeGeometry args={[34, 8.1]} />
        <meshStandardMaterial
          color="#F3DFFF"
          transparent
          opacity={0.08}
          depthWrite={false}
          roughness={0.08}
          metalness={0.9}
        />
      </mesh>

      {/* Gate Boarding Desk & Overhead Gate Sign */}
      <group position={[-5.85, 0, -4.2]}>
        <RoundedBox radius={0.18} args={[4.8, 1.16, 1.1]} castShadow receiveShadow position={[0, 0.58, 0]}>
          <meshStandardMaterial color="#160D2B" roughness={0.4} metalness={0.3} />
        </RoundedBox>
        <mesh position={[0, 1.18, 0]}>
          <boxGeometry args={[5.0, 0.08, 1.25]} />
          <meshStandardMaterial color="#C4B5FD" emissive="#8B5CF6" emissiveIntensity={0.45} />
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
      <group position={[9.35, 3.15, -1.6]} rotation={[0, -0.45, 0]}>
        <mesh>
          <boxGeometry args={[4.4, 2.4, 0.18]} />
          <meshStandardMaterial color="#180D23" metalness={0.6} roughness={0.3} />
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
      {[-9.37, 9.37].map((benchX) =>
        [1.2, 4.4].map((benchZ) => (
          <group
            key={`${benchX}_${benchZ}`}
            position={[benchX, 0, benchZ]}
            rotation={[0, -Math.sign(benchX) * 0.65, 0]}
          >
            {[-1, 1].map((x) => (
              <mesh key={x} position={[x, 0.18, 0]}>
                <boxGeometry args={[0.084, 0.36, 0.38]} />
                <meshStandardMaterial color="#86788a" />
              </mesh>
            ))}
            {/* Metal Beam */}
            <mesh position={[0, 0.36, 0]}>
              <boxGeometry args={[3.4, 0.08, 0.12]} />
              <meshStandardMaterial color="#64748B" metalness={0.85} roughness={0.25} />
            </mesh>
            {[-1.15, 0, 1.15].map((sx) => (
              <group key={sx} position={[sx, 0, 0]}>
                <mesh castShadow position={[0, 0.46, 0]}>
                  <boxGeometry args={[0.66, 0.1, 0.56]} />
                  <meshStandardMaterial color="#553D76" roughness={0.65} />
                </mesh>
                <mesh castShadow position={[0, 0.78, -0.24]}>
                  <boxGeometry args={[0.66, 0.62, 0.1]} />
                  <meshStandardMaterial color="#553D76" roughness={0.65} />
                </mesh>
              </group>
            ))}
          </group>
        )),
      )}

      {/* Exterior Tarmac Apron visible right through the glass */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.35, -36]}>
        <planeGeometry args={[180, 70]} />
        <meshStandardMaterial color="#655168" roughness={0.92} />
      </mesh>
      {/* Exterior Apron Floodlights */}
      {[-14, 14].map((lx) => (
        <mesh key={lx} position={[lx, 2.2, -16]}>
          <sphereGeometry args={[0.35, 10, 10]} />
          <meshStandardMaterial color="#FDE68A" emissive="#F59E0B" emissiveIntensity={2.5} />
        </mesh>
      ))}
      {/* Jet Bridge leading out to aircraft */}
      <mesh position={[10.6, 1.45, -11.5]} rotation={[0, -0.45, 0]}>
        <boxGeometry args={[1.9, 1.95, 9]} />
        <meshStandardMaterial color="#475569" roughness={0.55} />
      </mesh>

      {/* Real Parked Flight 404 Airliner visible outside the window! */}
      <group position={[0.78, 2.3, -17.8]} rotation={[0, 1.08, 0]} scale={[1.05, 1.05, 1.05]}>
        <AircraftExterior
          gearExtended={1}
          frame={frame}
          high={high}
          engineRpm={frame.still ? 0 : 0.18}
          landingLights
        />
      </group>

      <TerminalDetails frame={frame} />
      <Passengers passengers={passengers} me={myPlayerId} frame={frame} />
    </group>
  );
}
