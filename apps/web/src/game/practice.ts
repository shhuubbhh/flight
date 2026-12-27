import { useEffect, useState } from "react";
import {
  CRASH_DURATION_MS,
  MIN_FLIGHT_DURATION_SEC,
  MAX_FLIGHT_DURATION_SEC,
  MAYDAY_DURATION_MS,
  TAKEOFF_DURATION_MS,
  SEAT_EXCHANGE_DURATION_MS,
  type EntropyRequestRecord,
  type GamePhase,
  type RoomStateSnapshot,
  type FlightStatusLabel,
} from "@flight404/game-types";
import { AVATAR_CATALOG, buildSeatLayout } from "@flight404/shared";

const idle = (purpose: EntropyRequestRecord["purpose"]): EntropyRequestRecord => ({
  purpose,
  provider: "",
  sequenceNumber: "",
  seed: null,
  status: "IDLE",
  isMock: true,
  requestTxHash: null,
  fulfillmentTxHash: null,
  requestedAt: null,
  fulfilledAt: null,
});

function shuffled<T>(items: T[]) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function practiceRoom(): RoomStateSnapshot {
  const now = Date.now();
  return {
    roomId: "solo",
    flightId: "solo",
    flightNumber: "PRACTICE",
    roomCode: "LOCAL",
    gate: "A4",
    roomName: "Solo practice",
    isPrivate: true,
    capacity: 12,
    survivorCount: 3,
    hostId: "0",
    phase: "LOBBY",
    phaseDeadlineAt: null,
    phaseStartedAt: now,
    serverTime: now,
    randomnessMode: "MOCK",
    blockchainNetwork: "Offline",
    contractAddress: null,
    contractFlightId: null,
    algorithmVersion: "practice",
    flightStatusLabel: "Boarding",
    flightStartedAt: null,
    revealedFlightDurationSec: null,
    cosmetics: { crashEnvironment: "ocean", timeOfDay: "dusk", weather: "clear" },
    passengers: ["You", "Aria", "Ravi", "Kai", "Ivy", "Theo", "Noor", "Sol", "Mira", "Zoe", "Jin", "Sam"].map(
      (displayName, i) => ({
        id: String(i),
        displayName,
        avatarId: AVATAR_CATALOG[i % AVATAR_CATALOG.length].id,
        pseudonymHash: "",
        isBot: i !== 0,
        isHost: i === 0,
        connected: true,
        joinedAt: now,
        originalSeat: null,
        currentSeat: null,
        finalSeat: null,
        survived: null,
      }),
    ),
    spectators: [],
    pendingExchanges: [],
    exchangeHistory: [],
    chatMessages: [],
    entropyRequests: {
      SEAT_ASSIGNMENT: idle("SEAT_ASSIGNMENT"),
      FLIGHT_CONFIG: idle("FLIGHT_CONFIG"),
      WINNERS: idle("WINNERS"),
    },
    commitments: { rosterCommitment: null, initialSeatCommitment: null, finalSeatCommitment: null },
    results: [],
    winningSeats: [],
  };
}

// This simulation never enters the socket store or creates verification records.
type PracticeState = RoomStateSnapshot & { practiceSeconds?: number };

function practiceDuration() {
  const span = MAX_FLIGHT_DURATION_SEC - MIN_FLIGHT_DURATION_SEC + 1;
  const byte = new Uint8Array(1);
  do {
    crypto.getRandomValues(byte);
  } while (byte[0] >= 256 - (256 % span));
  return MIN_FLIGHT_DURATION_SEC + (byte[0] % span);
}
export function advance(room: PracticeState): PracticeState {
  const now = Date.now();
  const next = (phase: GamePhase, status: FlightStatusLabel, ms?: number): RoomStateSnapshot => ({
    ...room,
    phase,
    phaseStartedAt: now,
    flightStatusLabel: status,
    phaseDeadlineAt: ms ? now + ms : null,
  });
  switch (room.phase) {
    case "LOBBY": {
      const seats = shuffled(buildSeatLayout(room.capacity));
      return {
        ...next("SEAT_EXCHANGE", "Boarding", SEAT_EXCHANGE_DURATION_MS),
        passengers: room.passengers.map((p, i) => ({
          ...p,
          currentSeat: seats[i].label,
          originalSeat: seats[i].label,
        })),
      };
    }
    case "SEAT_EXCHANGE":
      return {
        ...next("TAKEOFF", "Climbing", TAKEOFF_DURATION_MS),
        passengers: room.passengers.map((p) => ({ ...p, finalSeat: p.currentSeat })),
      };
    case "TAKEOFF":
      return { ...next("IN_FLIGHT", "Cruising"), practiceSeconds: practiceDuration(), flightStartedAt: now };
    case "IN_FLIGHT":
      return next("MAYDAY", "Emergency", MAYDAY_DURATION_MS);
    case "MAYDAY":
      return next("CRASH", "Impact", CRASH_DURATION_MS);
    case "CRASH": {
      const winningSeats = shuffled(room.passengers.map((p) => p.finalSeat!)).slice(0, room.survivorCount);
      const passengers = room.passengers.map((p) => ({
        ...p,
        survived: winningSeats.includes(p.finalSeat!),
      }));
      return {
        ...next("RESULTS", "Impact"),
        winningSeats,
        passengers,
        revealedFlightDurationSec: room.practiceSeconds ?? null,
        results: passengers.map((p) => {
          const originalSeatSurvived = winningSeats.includes(p.originalSeat!);
          return {
            ...p,
            playerId: p.id,
            originalSeat: p.originalSeat!,
            finalSeat: p.finalSeat!,
            originalSeatSurvived,
            tradedAwaySurvival: originalSeatSurvived && !p.survived,
            savedByExchange: !originalSeatSurvived && p.survived,
            unlockedAchievements: [],
          };
        }),
      };
    }
    default:
      return room;
  }
}

export function usePractice(enabled: boolean) {
  const [room, setRoom] = useState<PracticeState | null>(() => (enabled ? practiceRoom() : null));
  const deadline =
    room?.phase === "IN_FLIGHT" && room.practiceSeconds
      ? room.phaseStartedAt + room.practiceSeconds * 1000
      : room?.phaseDeadlineAt;
  useEffect(() => {
    if (!deadline) return;
    const id = window.setTimeout(() => setRoom((r) => r && advance(r)), Math.max(0, deadline - Date.now()));
    return () => clearTimeout(id);
  }, [deadline]);
  return {
    room,
    next: () => setRoom((r) => r && advance(r)),
    swap: (seat: string) => setRoom((r) => r && trade(r, seat)),
  };
}

export function trade(r: RoomStateSnapshot, seat: string) {
  if (r.phase !== "SEAT_EXCHANGE" || Date.now() >= r.phaseDeadlineAt!) return r;
  const target = r.passengers.find((p) => p.currentSeat === seat && p.isBot);
  if (!target) return r;
  return {
    ...r,
    passengers: r.passengers.map((p) =>
      p === target
        ? { ...p, currentSeat: r.passengers[0].currentSeat }
        : p.isHost
          ? { ...p, currentSeat: seat }
          : p,
    ),
  };
}
