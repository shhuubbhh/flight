/**
 * Flight 404 — Deterministic Verifiable Randomness Engine (v2)
 *
 * Strictly zero Math.random() calls anywhere in this package.
 * Uses keccak256 domain-separated hashing + rejection sampling
 * with exact parity to contracts/src/Flight404.sol (algorithm: flight404-keccak-v2).
 */
import { encodeAbiParameters, encodePacked, keccak256, parseAbiParameters, type Hex } from "viem";

import {
  ALGORITHM_VERSION,
  LEGACY_ALGORITHM_VERSION,
  MIN_FLIGHT_DURATION_SEC,
  MAX_FLIGHT_DURATION_SEC,
} from "@flight404/game-types";
export { ALGORITHM_VERSION };
// Retain the v1 hash domain so only the bounded duration draw changes.
export const DOMAIN_TAG = "FLIGHT404_V1";

export const PURPOSE_TAGS = {
  SEAT_SHUFFLE: 1,
  PLAYER_SHUFFLE: 2,
  FLIGHT_DURATION: 3,
  CRASH_ENV: 4,
  WEATHER: 5,
  TIME_OF_DAY: 6,
  WINNERS: 7,
} as const;

export const CRASH_ENVIRONMENTS = ["ocean", "desert", "snow", "island", "grassland"] as const;
export const WEATHER_MODES = ["clear", "overcast", "storm", "sunset"] as const;
export const TIME_OF_DAY_MODES = ["day", "dusk", "night"] as const;

export type CrashEnvironment = (typeof CRASH_ENVIRONMENTS)[number];
export type WeatherMode = (typeof WEATHER_MODES)[number];
export type TimeOfDay = (typeof TIME_OF_DAY_MODES)[number];

const UINT256_MOD = 1n << 256n;
const SEAT_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

/**
 * Generates standard cabin seat labels in A-F aisle layout:
 * 1A, 1B, 1C, 1D, 1E, 1F, 2A, ...
 */
export function generateSeatLabels(capacity: number): string[] {
  if (!Number.isInteger(capacity) || capacity <= 0 || capacity % 6 !== 0) {
    throw new Error(`Capacity must be a positive multiple of 6, got ${capacity}`);
  }
  const rows = capacity / 6;
  const seats: string[] = [];
  for (let row = 1; row <= rows; row++) {
    for (const letter of SEAT_LETTERS) {
      seats.push(`${row}${letter}`);
    }
  }
  return seats;
}

/**
 * Converts a player ID + flightId into a pseudonymous bytes32 identifier
 * so personal names are never published on-chain.
 */
export function derivePseudonymHash(flightIdHex: Hex, playerId: string): Hex {
  return keccak256(encodePacked(["string", "bytes32", "string"], ["FLIGHT404_PID", flightIdHex, playerId]));
}

/**
 * Converts a flight string ID into a canonical bytes32 flightId used on-chain.
 */
export function toFlightIdBytes32(flightId: string): Hex {
  return keccak256(encodePacked(["string"], [flightId]));
}

/**
 * Canonical sorted commitment over the passenger roster (pseudonym hashes).
 * Matches Solidity: keccak256(abi.encode(sortedPseudonyms))
 */
export function computeRosterCommitment(pseudonymHashes: Hex[]): Hex {
  const sorted = [...pseudonymHashes].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  return keccak256(encodeAbiParameters(parseAbiParameters("bytes32[]"), [sorted]));
}

export interface SeatMappingEntry {
  pseudonymHash: Hex;
  seat: string;
}

/**
 * Canonical commitment over a seat assignment mapping (initial or final).
 * Sorts deterministically by seat index then pseudonym hash.
 * Matches Solidity: keccak256(abi.encode(sortedPseudonyms, sortedSeatIndices))
 */
export function computeSeatMappingCommitment(
  entries: SeatMappingEntry[],
  capacity: number
): Hex {
  const seatLabels = generateSeatLabels(capacity);
  const indexOf = new Map<string, number>();
  seatLabels.forEach((label, idx) => indexOf.set(label, idx));

  const normalized = entries.map((e) => {
    const idx = indexOf.get(e.seat);
    if (idx === undefined) throw new Error(`Invalid seat label ${e.seat} for capacity ${capacity}`);
    return { pseudonymHash: e.pseudonymHash.toLowerCase() as Hex, seatIndex: idx };
  });

  normalized.sort((a, b) => {
    if (a.seatIndex !== b.seatIndex) return a.seatIndex - b.seatIndex;
    return a.pseudonymHash.localeCompare(b.pseudonymHash);
  });

  const pseudonyms = normalized.map((x) => x.pseudonymHash);
  const seatIndices = normalized.map((x) => x.seatIndex);

  return keccak256(
    encodeAbiParameters(parseAbiParameters("bytes32[], uint16[]"), [pseudonyms, seatIndices])
  );
}

/**
 * Domain-separated keccak256 random word matching Solidity:
 * keccak256(abi.encodePacked("FLIGHT404_V1", uint8(purpose), bytes32(flightId), bytes32(seed), uint256(counter)))
 */
export function deriveWord(
  purpose: number,
  flightIdBytes32: Hex,
  seed: Hex,
  counter: bigint
): bigint {
  const hash = keccak256(
    encodePacked(
      ["string", "uint8", "bytes32", "bytes32", "uint256"],
      [DOMAIN_TAG, purpose, flightIdBytes32, seed, counter]
    )
  );
  return BigInt(hash);
}

/**
 * Unbiased bounded integer in [0, upperExclusive) using rejection sampling.
 * Exact parity with Flight404.sol `_uniformIndex`.
 */
export function createUniformSampler(purpose: number, flightIdBytes32: Hex, seed: Hex) {
  let counter = 0n;
  return function nextInt(upperExclusive: number): number {
    if (!Number.isInteger(upperExclusive) || upperExclusive <= 0) {
      throw new Error(`upperExclusive must be positive integer, got ${upperExclusive}`);
    }
    if (upperExclusive === 1) return 0;
    const bound = BigInt(upperExclusive);
    const limit = UINT256_MOD - (UINT256_MOD % bound);
    while (true) {
      const value = deriveWord(purpose, flightIdBytes32, seed, counter);
      counter += 1n;
      if (value < limit) {
        return Number(value % bound);
      }
    }
  };
}

/**
 * Deterministic seat assignment using Fisher-Yates shuffle over seat indices.
 * Reproducible from (flightIdBytes32, seatSeed, capacity, canonicalRoster).
 */
export function assignSeatsDeterministic(params: {
  flightIdBytes32: Hex;
  seatSeed: Hex;
  capacity: number;
  pseudonymHashes: Hex[];
}): SeatMappingEntry[] {
  const { flightIdBytes32, seatSeed, capacity, pseudonymHashes } = params;
  if (pseudonymHashes.length === 0) throw new Error("Passenger roster cannot be empty");
  if (pseudonymHashes.length > capacity) {
    throw new Error(`Passenger count ${pseudonymHashes.length} exceeds capacity ${capacity}`);
  }
  const uniqueCheck = new Set(pseudonymHashes.map((h) => h.toLowerCase()));
  if (uniqueCheck.size !== pseudonymHashes.length) {
    throw new Error("Duplicate pseudonym hash in roster");
  }

  const canonicalRoster = [...pseudonymHashes]
    .map((h) => h.toLowerCase() as Hex)
    .sort((a, b) => a.localeCompare(b));

  const seatLabels = generateSeatLabels(capacity);
  const seatIndices = seatLabels.map((_, i) => i);

  // Full Fisher-Yates shuffle over all seats
  const nextSeatIdx = createUniformSampler(PURPOSE_TAGS.SEAT_SHUFFLE, flightIdBytes32, seatSeed);
  for (let i = seatIndices.length - 1; i > 0; i--) {
    const j = nextSeatIdx(i + 1);
    const tmp = seatIndices[i];
    seatIndices[i] = seatIndices[j];
    seatIndices[j] = tmp;
  }

  // Assign first N shuffled seats to canonical sorted roster
  return canonicalRoster.map((pseudonymHash, i) => ({
    pseudonymHash,
    seat: seatLabels[seatIndices[i]],
  }));
}

/**
 * Deterministic flight duration (15–20s inclusive for v2) and cosmetic environment from flightSeed.
 * NEVER used for selecting winning seats.
 */
export function deriveFlightConfiguration(params: {
  algorithmVersion?: string;
  flightIdBytes32: Hex;
  flightSeed: Hex;
}): {
  flightDurationSec: number;
  crashEnvironment: CrashEnvironment;
  weather: WeatherMode;
  timeOfDay: TimeOfDay;
} {
  const { flightIdBytes32, flightSeed } = params;
  const version = params.algorithmVersion ?? ALGORITHM_VERSION;
  if (version !== ALGORITHM_VERSION && version !== LEGACY_ALGORITHM_VERSION) throw new Error("Unsupported flight algorithm");
  const durationSampler = createUniformSampler(PURPOSE_TAGS.FLIGHT_DURATION, flightIdBytes32, flightSeed);
  const envSampler = createUniformSampler(PURPOSE_TAGS.CRASH_ENV, flightIdBytes32, flightSeed);
  const weatherSampler = createUniformSampler(PURPOSE_TAGS.WEATHER, flightIdBytes32, flightSeed);
  const timeSampler = createUniformSampler(PURPOSE_TAGS.TIME_OF_DAY, flightIdBytes32, flightSeed);

  return {
    flightDurationSec: version === LEGACY_ALGORITHM_VERSION
      ? 30 + durationSampler(31)
      : MIN_FLIGHT_DURATION_SEC + durationSampler(MAX_FLIGHT_DURATION_SEC - MIN_FLIGHT_DURATION_SEC + 1),
    crashEnvironment: CRASH_ENVIRONMENTS[envSampler(CRASH_ENVIRONMENTS.length)],
    weather: WEATHER_MODES[weatherSampler(WEATHER_MODES.length)],
    timeOfDay: TIME_OF_DAY_MODES[timeSampler(TIME_OF_DAY_MODES.length)],
  };
}

/**
 * Deterministic winner selection using partial Fisher-Yates sampling without replacement
 * over the canonically sorted final occupied seats.
 * Exact parity with Flight404.sol `selectWinners`.
 */
export function selectWinnersDeterministic(params: {
  flightIdBytes32: Hex;
  winnerSeed: Hex;
  occupiedSeats: string[];
  survivorCount: number;
  capacity: number;
}): string[] {
  const { flightIdBytes32, winnerSeed, occupiedSeats, survivorCount, capacity } = params;
  const seatLabels = generateSeatLabels(capacity);
  const indexOf = new Map<string, number>();
  seatLabels.forEach((label, idx) => indexOf.set(label, idx));

  const poolIndices = occupiedSeats.map((s) => {
    const idx = indexOf.get(s);
    if (idx === undefined) throw new Error(`Invalid seat ${s} for capacity ${capacity}`);
    return idx;
  });

  if (new Set(poolIndices).size !== poolIndices.length) {
    throw new Error("Duplicate seat in occupiedSeats");
  }
  if (survivorCount <= 0 || survivorCount >= poolIndices.length) {
    throw new Error(
      `Invalid survivorCount ${survivorCount} for ${poolIndices.length} occupied seats`
    );
  }

  // Canonical ascending sort by seat index
  poolIndices.sort((a, b) => a - b);

  const nextIdx = createUniformSampler(PURPOSE_TAGS.WINNERS, flightIdBytes32, winnerSeed);
  const winners: string[] = [];
  const n = poolIndices.length;

  for (let i = 0; i < survivorCount; i++) {
    const j = i + nextIdx(n - i);
    const chosen = poolIndices[j];
    poolIndices[j] = poolIndices[i];
    poolIndices[i] = chosen;
    winners.push(seatLabels[chosen]);
  }

  return winners;
}

export interface IndependentVerificationInput {
  algorithmVersion?: string;
  flightId: string;
  capacity: number;
  survivorCount: number;
  canonicalRoster: Hex[];
  rosterCommitment: Hex | null;
  seatSeed: Hex | null;
  initialSeatAssignments: SeatMappingEntry[];
  initialSeatCommitment: Hex | null;
  finalSeatMapping: SeatMappingEntry[];
  finalSeatCommitment: Hex | null;
  flightSeed: Hex | null;
  recordedFlightDurationSec: number | null;
  recordedCrashEnvironment: CrashEnvironment | null;
  winnerSeed: Hex | null;
  recordedWinningSeats: string[];
}

export interface IndependentVerificationReport {
  verified: boolean;
  algorithmVersion: string;
  checks: Array<{
    name: string;
    passed: boolean;
    expected: string;
    computed: string;
  }>;
  recomputedInitialSeats: SeatMappingEntry[];
  recomputedFlightDurationSec: number | null;
  recomputedCrashEnvironment: CrashEnvironment | null;
  recomputedWinningSeats: string[];
}

/**
 * Fully independent client-side & server-side verification routine.
 * Re-runs every commitment and deterministic algorithm step from scratch.
 */
export function verifyFlightOutcome(input: IndependentVerificationInput): IndependentVerificationReport {
  const flightIdBytes32 = toFlightIdBytes32(input.flightId);
  const checks: IndependentVerificationReport["checks"] = [];

  // 1. Roster commitment check
  const computedRosterCommitment = computeRosterCommitment(input.canonicalRoster);
  checks.push({
    name: "Roster Commitment",
    passed:
      !!input.rosterCommitment &&
      computedRosterCommitment.toLowerCase() === input.rosterCommitment.toLowerCase(),
    expected: input.rosterCommitment ?? "missing",
    computed: computedRosterCommitment,
  });

  // 2. Initial seat assignment reproduction
  let recomputedInitialSeats: SeatMappingEntry[] = [];
  if (input.seatSeed) {
    recomputedInitialSeats = assignSeatsDeterministic({
      flightIdBytes32,
      seatSeed: input.seatSeed,
      capacity: input.capacity,
      pseudonymHashes: input.canonicalRoster,
    });
    const computedInitCommit = computeSeatMappingCommitment(recomputedInitialSeats, input.capacity);
    checks.push({
      name: "Initial Seat Assignment & Commitment",
      passed:
        !!input.initialSeatCommitment &&
        computedInitCommit.toLowerCase() === input.initialSeatCommitment.toLowerCase() &&
        recomputedInitialSeats.length === input.initialSeatAssignments.length,
      expected: input.initialSeatCommitment ?? "missing",
      computed: computedInitCommit,
    });
  } else {
    checks.push({
      name: "Initial Seat Assignment & Commitment",
      passed: false,
      expected: "seat seed present",
      computed: "missing",
    });
  }

  // 3. Final seat mapping integrity (same passengers, unique valid seats)
  const finalRosterSet = new Set(input.finalSeatMapping.map((m) => m.pseudonymHash.toLowerCase()));
  const finalSeatSet = new Set(input.finalSeatMapping.map((m) => m.seat));
  const computedFinalCommit = computeSeatMappingCommitment(input.finalSeatMapping, input.capacity);
  const rosterMatch =
    finalRosterSet.size === input.canonicalRoster.length &&
    input.canonicalRoster.every((h) => finalRosterSet.has(h.toLowerCase()));
  const uniqueSeats = finalSeatSet.size === input.finalSeatMapping.length;
  checks.push({
    name: "Final Seat Mapping Commitment & Uniqueness",
    passed:
      rosterMatch &&
      uniqueSeats &&
      !!input.finalSeatCommitment &&
      computedFinalCommit.toLowerCase() === input.finalSeatCommitment.toLowerCase(),
    expected: input.finalSeatCommitment ?? "missing",
    computed: computedFinalCommit,
  });

  // 4. Flight duration & crash environment reproduction
  let recomputedDuration: number | null = null;
  let recomputedEnv: CrashEnvironment | null = null;
  const version = input.algorithmVersion ?? ALGORITHM_VERSION;
  const supported = version === ALGORITHM_VERSION || version === LEGACY_ALGORITHM_VERSION;
  const durationLabel =
    version === LEGACY_ALGORITHM_VERSION ? "Flight Duration (30–60s)" : "Flight Duration (15–20s)";
  if (input.flightSeed && supported) {
    const cfg = deriveFlightConfiguration({
      flightIdBytes32,
      flightSeed: input.flightSeed,
      algorithmVersion: version,
    });
    recomputedDuration = cfg.flightDurationSec;
    recomputedEnv = cfg.crashEnvironment;
    checks.push({
      name: durationLabel,
      passed:
        input.recordedFlightDurationSec === cfg.flightDurationSec &&
        input.recordedCrashEnvironment === cfg.crashEnvironment,
      expected: `${input.recordedFlightDurationSec ?? "?"}s / ${input.recordedCrashEnvironment ?? "?"}`,
      computed: `${cfg.flightDurationSec}s / ${cfg.crashEnvironment}`,
    });
  } else {
    checks.push({
      name: durationLabel,
      passed: false,
      expected: supported ? "flight seed present" : "supported algorithm version",
      computed: supported ? "missing" : version,
    });
  }

  // 5. Winner selection reproduction
  let recomputedWinningSeats: string[] = [];
  if (input.winnerSeed && input.finalSeatMapping.length > input.survivorCount) {
    recomputedWinningSeats = selectWinnersDeterministic({
      flightIdBytes32,
      winnerSeed: input.winnerSeed,
      occupiedSeats: input.finalSeatMapping.map((m) => m.seat),
      survivorCount: input.survivorCount,
      capacity: input.capacity,
    });
    const recSorted = [...input.recordedWinningSeats].sort().join(",");
    const compSorted = [...recomputedWinningSeats].sort().join(",");
    const allOccupied = recomputedWinningSeats.every((s) => finalSeatSet.has(s));
    const uniqueWinners = new Set(recomputedWinningSeats).size === input.survivorCount;
    checks.push({
      name: "Winning Seats Selection",
      passed: allOccupied && uniqueWinners && recSorted === compSorted,
      expected: recSorted,
      computed: compSorted,
    });
  } else {
    checks.push({
      name: "Winning Seats Selection",
      passed: false,
      expected: "winner seed present",
      computed: "missing",
    });
  }

  return {
    verified: checks.every((c) => c.passed),
    algorithmVersion: version,
    checks,
    recomputedInitialSeats,
    recomputedFlightDurationSec: recomputedDuration,
    recomputedCrashEnvironment: recomputedEnv,
    recomputedWinningSeats,
  };
}

/**
 * Deterministic seed derivation helper ONLY for MOCK development mode and test vectors.
 * Never used in production PYTH_ENTROPY mode.
 */
export function deriveMockSeed(label: string, flightId: string, nonce: number): Hex {
  return keccak256(
    encodePacked(["string", "string", "string", "uint256"], ["FLIGHT404_MOCK_DEV_ONLY", label, flightId, BigInt(nonce)])
  );
}
