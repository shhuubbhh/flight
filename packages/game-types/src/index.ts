export const SUPPORTED_CAPACITIES = [12, 24, 36, 60, 100] as const;
export type AircraftCapacity = (typeof SUPPORTED_CAPACITIES)[number];

export const DEFAULT_CAPACITY: AircraftCapacity = 36;
export const MIN_PASSENGERS = 6;
export const DEFAULT_SURVIVORS = 3;
export const MIN_SURVIVORS = 1;
export const MAX_SURVIVORS = 5;
export const SEAT_EXCHANGE_DURATION_MS = 30_000;
export const SEAT_ASSIGNMENT_REVEAL_MS = 4_500;
export const SEATS_LOCKED_PAUSE_MS = 2_000;
export const TAKEOFF_DURATION_MS = 10_000;
export const MAYDAY_DURATION_MS = 4_500;
export const CRASH_DURATION_MS = 7_000;
export const RESULTS_REVEAL_DURATION_MS = 12_000;
export const MIN_FLIGHT_DURATION_SEC = 15;
export const MAX_FLIGHT_DURATION_SEC = 20;
export const LEGACY_ALGORITHM_VERSION = "flight404-keccak-v1";
export const ALGORITHM_VERSION = "flight404-keccak-v2";
export const REMOVAL_MESSAGE = "You have been removed from the flight by the host.";

export type GamePhase =
  | "LOBBY"
  | "BOARDING_CLOSED"
  | "SEAT_RANDOMNESS_PENDING"
  | "SEAT_ASSIGNMENT"
  | "SEAT_EXCHANGE"
  | "SEATS_LOCKED"
  | "FLIGHT_RANDOMNESS_PENDING"
  | "TAKEOFF"
  | "IN_FLIGHT"
  | "MAYDAY"
  | "CRASH"
  | "WINNER_RANDOMNESS_PENDING"
  | "RESULTS"
  | "COMPLETED"
  | "CANCELLED"
  | "ERROR";

export const VALID_TRANSITIONS: Record<GamePhase, readonly GamePhase[]> = {
  LOBBY: ["BOARDING_CLOSED", "CANCELLED", "ERROR"],
  BOARDING_CLOSED: ["SEAT_RANDOMNESS_PENDING", "CANCELLED", "ERROR"],
  SEAT_RANDOMNESS_PENDING: ["SEAT_ASSIGNMENT", "CANCELLED", "ERROR"],
  SEAT_ASSIGNMENT: ["SEAT_EXCHANGE", "CANCELLED", "ERROR"],
  SEAT_EXCHANGE: ["SEATS_LOCKED", "CANCELLED", "ERROR"],
  SEATS_LOCKED: ["FLIGHT_RANDOMNESS_PENDING", "CANCELLED", "ERROR"],
  FLIGHT_RANDOMNESS_PENDING: ["TAKEOFF", "CANCELLED", "ERROR"],
  TAKEOFF: ["IN_FLIGHT", "CANCELLED", "ERROR"],
  IN_FLIGHT: ["MAYDAY", "CANCELLED", "ERROR"],
  MAYDAY: ["CRASH", "CANCELLED", "ERROR"],
  CRASH: ["WINNER_RANDOMNESS_PENDING", "CANCELLED", "ERROR"],
  WINNER_RANDOMNESS_PENDING: ["RESULTS", "CANCELLED", "ERROR"],
  RESULTS: ["COMPLETED", "CANCELLED", "ERROR"],
  COMPLETED: [],
  CANCELLED: [],
  ERROR: ["CANCELLED"],
};

export type RandomnessMode = "MOCK" | "PYTH_ENTROPY";
export type RandomnessPurpose = "SEAT_ASSIGNMENT" | "FLIGHT_CONFIG" | "WINNERS";
export type EntropyStatus = "IDLE" | "REQUESTED" | "FULFILLED" | "FAILED";
export type CrashEnvironment = "ocean" | "desert" | "snow" | "island" | "grassland";
export type WeatherMode = "clear" | "overcast" | "storm" | "sunset";
export type TimeOfDay = "day" | "dusk" | "night";

export type CameraMode =
  | "auto"
  | "chase"
  | "window"
  | "firstPerson"
  | "cabin"
  | "cockpit"
  | "wing"
  | "front"
  | "side"
  | "low"
  | "engine"
  | "wide"
  | "distant";

export type GraphicsPreset = "LOW" | "MEDIUM" | "HIGH";

export type SeatExchangeStatus =
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "CANCELLED"
  | "EXPIRED"
  | "INVALIDATED";

export type FlightStatusLabel =
  | "Boarding"
  | "Departed"
  | "Climbing"
  | "Cruising"
  | "Entering cloud layer"
  | "Flight in progress"
  | "Turbulence ahead"
  | "Emergency"
  | "Impact"
  | "Locating survivors";

export interface PlayerIdentity {
  id: string;
  displayName: string;
  avatarId: string;
  walletAddress?: string;
  isBot?: boolean;
}

export interface GuestSession {
  player: PlayerIdentity;
  token: string;
  expiresAt: number;
}

export interface RoomPassenger {
  id: string;
  pseudonymHash: string;
  displayName: string;
  avatarId: string;
  isBot: boolean;
  isHost: boolean;
  connected: boolean;
  originalSeat: string | null;
  finalSeat: string | null;
  currentSeat: string | null;
  survived: boolean | null;
  joinedAt: number;
  stats?: {
    totalFlights: number;
    totalSurvivals: number;
    survivalRate: number;
    currentStreak: number;
    totalExchanges: number;
  };
}

export interface SeatExchangeRequest {
  id: string;
  flightId: string;
  requesterId: string;
  requesterName: string;
  requesterSeat: string;
  receiverId: string;
  receiverName: string;
  receiverSeat: string;
  status: SeatExchangeStatus;
  createdAt: number;
  resolvedAt: number | null;
  reason?: string;
}

export interface EntropyRequestRecord {
  purpose: RandomnessPurpose;
  provider: string;
  sequenceNumber: string;
  requestTxHash: string | null;
  fulfillmentTxHash: string | null;
  seed: string | null;
  status: EntropyStatus;
  requestedAt: number | null;
  fulfilledAt: number | null;
  errorMessage?: string;
  isMock: boolean;
}

export interface FlightCosmetics {
  crashEnvironment: CrashEnvironment;
  weather: WeatherMode;
  timeOfDay: TimeOfDay;
}

export interface ChatMessage {
  id: string;
  flightId: string;
  playerId: string;
  senderName: string;
  avatarId: string;
  message: string;
  reaction?: string;
  isSystem?: boolean;
  createdAt: number;
}

export interface SpectatorInfo {
  id: string;
  displayName: string;
  avatarId: string;
  connected: boolean;
}

export interface FlightResultEntry {
  playerId: string;
  displayName: string;
  avatarId: string;
  isBot: boolean;
  originalSeat: string;
  finalSeat: string;
  survived: boolean;
  originalSeatSurvived: boolean;
  tradedAwaySurvival: boolean;
  savedByExchange: boolean;
  unlockedAchievements: string[];
}

export interface RoomStateSnapshot {
  roomId: string;
  flightId: string;
  flightNumber: string;
  roomCode: string;
  roomName: string;
  isPrivate: boolean;
  hostId: string;
  gate: string;
  capacity: AircraftCapacity;
  survivorCount: number;
  phase: GamePhase;
  phaseStartedAt: number;
  phaseDeadlineAt: number | null;
  serverTime: number;
  randomnessMode: RandomnessMode;
  blockchainNetwork: string;
  contractAddress: string | null;
  contractFlightId: string | null;
  algorithmVersion: string;
  flightStatusLabel: FlightStatusLabel;
  // Intentionally NEVER expose exact flightDurationSec to clients during IN_FLIGHT.
  // Only revealed in RESULTS/COMPLETED and verification views.
  flightStartedAt: number | null;
  revealedFlightDurationSec: number | null;
  cosmetics: FlightCosmetics;
  passengers: RoomPassenger[];
  spectators: SpectatorInfo[];
  pendingExchanges: SeatExchangeRequest[];
  exchangeHistory: SeatExchangeRequest[];
  entropyRequests: Record<RandomnessPurpose, EntropyRequestRecord>;
  commitments: {
    rosterCommitment: string | null;
    initialSeatCommitment: string | null;
    finalSeatCommitment: string | null;
  };
  winningSeats: string[];
  results: FlightResultEntry[];
  chatMessages: ChatMessage[];
  cancelReason?: string;
  errorMessage?: string;
}

export interface RoomSummary {
  roomId: string;
  flightId: string;
  flightNumber: string;
  roomCode: string;
  roomName: string;
  isPrivate: boolean;
  phase: GamePhase;
  capacity: AircraftCapacity;
  passengerCount: number;
  survivorCount: number;
  hostName: string;
  randomnessMode: RandomnessMode;
  boardingDeadlineAt: number | null;
  createdAt: number;
}

export interface VerificationBundle {
  flightId: string;
  flightNumber: string;
  randomnessMode: RandomnessMode;
  isBlockchainVerified: boolean;
  blockchainNetwork: string;
  chainId: number | null;
  explorerUrl: string | null;
  contractAddress: string | null;
  contractFlightId: string | null;
  pythEntropyAddress: string | null;
  provider: string;
  algorithmVersion: string;
  capacity: AircraftCapacity;
  passengerCount: number;
  survivorCount: number;
  earliestWinnerRequestTime: number | null;
  flightDurationSec: number | null;
  crashEnvironment: CrashEnvironment;
  canonicalRoster: string[]; // sorted pseudonymous hashes
  rosterDisplayMap: Record<string, { displayName: string; avatarId: string; isBot: boolean }>;
  rosterCommitment: string | null;
  initialSeatCommitment: string | null;
  finalSeatCommitment: string | null;
  initialSeatAssignments: Array<{ pseudonymHash: string; seat: string }>;
  finalSeatMapping: Array<{ pseudonymHash: string; seat: string }>;
  winningSeats: string[];
  entropyRequests: Record<RandomnessPurpose, EntropyRequestRecord>;
  createdAt: number;
  completedAt: number | null;
  status: GamePhase;
  notes: string[];
}

export interface LeaderboardEntry {
  rank: number;
  playerId: string;
  displayName: string;
  avatarId: string;
  totalFlights: number;
  totalSurvivals: number;
  survivalRate: number;
  currentStreak: number;
  longestStreak: number;
  totalExchanges: number;
  savedByExchange: number;
  tradedAwaySurvival: number;
}

export type LeaderboardMetric =
  | "survivals"
  | "survivalRate"
  | "longestStreak"
  | "totalFlights"
  | "savedByExchange";

export type LeaderboardPeriod = "daily" | "weekly" | "all";

export interface FlightHistoryEntry {
  flightId: string;
  flightNumber: string;
  roomName: string;
  capacity: AircraftCapacity;
  passengerCount: number;
  survivorCount: number;
  phase: GamePhase;
  randomnessMode: RandomnessMode;
  winningSeats: string[];
  survivorNames: string[];
  crashEnvironment: CrashEnvironment;
  flightDurationSec: number | null;
  createdAt: number;
  completedAt: number | null;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  color: string;
}

export interface ServerConfigInfo {
  randomnessMode: RandomnessMode;
  allowDevBots: boolean;
  blockchainNetwork: string;
  chainId: number;
  contractAddress: string | null;
  pythEntropyAddress: string;
  pythEntropyProvider: string;
  explorerUrl: string;
  algorithmVersion: string;
  supportedCapacities: readonly AircraftCapacity[];
  minPassengers: number;
  minSurvivors: number;
  maxSurvivors: number;
  persistenceMode: "postgres" | "local";
  redisMode: "redis" | "memory";
}

export function canTransition(from: GamePhase, to: GamePhase): boolean {
  return VALID_TRANSITIONS[from].includes(to);
}
