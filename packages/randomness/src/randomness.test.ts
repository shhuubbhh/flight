import assert from "node:assert/strict";
import { toHex } from "viem";
import { describe, it } from "node:test";
import {
  assignSeatsDeterministic,
  computeRosterCommitment,
  computeSeatMappingCommitment,
  deriveFlightConfiguration,
  deriveMockSeed,
  derivePseudonymHash,
  generateSeatLabels,
  selectWinnersDeterministic,
  toFlightIdBytes32,
  verifyFlightOutcome,
} from "./index.js";

describe("Flight 404 Deterministic Randomness", () => {
  const flightId = "flight-test-0404";
  const flightIdBytes32 = toFlightIdBytes32(flightId);
  const roster = Array.from({ length: 12 }, (_, i) =>
    derivePseudonymHash(flightIdBytes32, `player-${i + 1}`)
  );
  const seatSeed = deriveMockSeed("SEAT", flightId, 1);
  const flightSeed = deriveMockSeed("FLIGHT", flightId, 2);
  const winnerSeed = deriveMockSeed("WINNER", flightId, 3);

  it("generates standard A-F aisle layout for supported capacities", () => {
    const seats36 = generateSeatLabels(36);
    assert.equal(seats36.length, 36);
    assert.equal(seats36[0], "1A");
    assert.equal(seats36[5], "1F");
    assert.equal(seats36[35], "6F");
    assert.equal(generateSeatLabels(100 + 2).length, 102);
  });

  it("assigns unique seats deterministically regardless of input roster order", () => {
    const a = assignSeatsDeterministic({
      flightIdBytes32,
      seatSeed,
      capacity: 36,
      pseudonymHashes: roster,
    });
    const b = assignSeatsDeterministic({
      flightIdBytes32,
      seatSeed,
      capacity: 36,
      pseudonymHashes: [...roster].reverse(),
    });
    assert.deepEqual(a, b);
    assert.equal(new Set(a.map((x) => x.seat)).size, roster.length);
  });

  it("keeps flight duration strictly within [15, 20] seconds across 200 seeds", () => {
    const draws = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const cfg = deriveFlightConfiguration({
        flightIdBytes32,
        flightSeed: deriveMockSeed("FLIGHT", flightId, i),
      });
      assert.ok(cfg.flightDurationSec >= 15 && cfg.flightDurationSec <= 20);
      draws.add(cfg.flightDurationSec);
    }
    assert.deepEqual([...draws].sort(), [15, 16, 17, 18, 19, 20]);
  });

  it("selects exact number of unique occupied winning seats", () => {
    const seats = assignSeatsDeterministic({
      flightIdBytes32,
      seatSeed,
      capacity: 36,
      pseudonymHashes: roster,
    });
    const occupied = seats.map((s) => s.seat);
    const winners = selectWinnersDeterministic({
      flightIdBytes32,
      winnerSeed,
      occupiedSeats: occupied,
      survivorCount: 3,
      capacity: 36,
    });
    assert.equal(winners.length, 3);
    assert.equal(new Set(winners).size, 3);
    assert.ok(winners.every((w) => occupied.includes(w)));

    // Order independence
    const winnersReversed = selectWinnersDeterministic({
      flightIdBytes32,
      winnerSeed,
      occupiedSeats: [...occupied].reverse(),
      survivorCount: 3,
      capacity: 36,
    });
    assert.deepEqual(winners, winnersReversed);
  });

  it("verifies a complete outcome and rejects tampered data", () => {
    const initial = assignSeatsDeterministic({
      flightIdBytes32,
      seatSeed,
      capacity: 36,
      pseudonymHashes: roster,
    });
    // Simulate a seat swap between index 0 and index 1
    const finalMap = initial.map((x) => ({ ...x }));
    const tmp = finalMap[0].seat;
    finalMap[0].seat = finalMap[1].seat;
    finalMap[1].seat = tmp;

    const cfg = deriveFlightConfiguration({ flightIdBytes32, flightSeed });
    const winners = selectWinnersDeterministic({
      flightIdBytes32,
      winnerSeed,
      occupiedSeats: finalMap.map((x) => x.seat),
      survivorCount: 3,
      capacity: 36,
    });

    const input = {
      flightId,
      capacity: 36,
      survivorCount: 3,
      canonicalRoster: roster,
      rosterCommitment: computeRosterCommitment(roster),
      seatSeed,
      initialSeatAssignments: initial,
      initialSeatCommitment: computeSeatMappingCommitment(initial, 36),
      finalSeatMapping: finalMap,
      finalSeatCommitment: computeSeatMappingCommitment(finalMap, 36),
      flightSeed,
      recordedFlightDurationSec: cfg.flightDurationSec,
      recordedCrashEnvironment: cfg.crashEnvironment,
      winnerSeed,
      recordedWinningSeats: winners,
    };
    const okReport = verifyFlightOutcome(input);
    assert.equal(okReport.verified, true);
    assert.equal(okReport.algorithmVersion, "flight404-keccak-v2");
    // Captured from the previous engine with this exact flight ID and Seed B.
    const legacy = { ...input, algorithmVersion: "flight404-keccak-v1", recordedFlightDurationSec: 60 };
    assert.equal(verifyFlightOutcome(legacy).verified, true);
    assert.equal(verifyFlightOutcome({ ...legacy, algorithmVersion: "flight404-keccak-v2" }).verified, false);
    assert.equal(verifyFlightOutcome({ ...input, algorithmVersion: "unsupported" }).verified, false);
    assert.equal(
      verifyFlightOutcome({ ...input, recordedFlightDurationSec: cfg.flightDurationSec === 15 ? 16 : 15 })
        .verified,
      false
    );

    const tamperedReport = verifyFlightOutcome({
      flightId,
      capacity: 36,
      survivorCount: 3,
      canonicalRoster: roster,
      rosterCommitment: computeRosterCommitment(roster),
      seatSeed,
      initialSeatAssignments: initial,
      initialSeatCommitment: computeSeatMappingCommitment(initial, 36),
      finalSeatMapping: finalMap,
      finalSeatCommitment: computeSeatMappingCommitment(finalMap, 36),
      flightSeed,
      recordedFlightDurationSec: cfg.flightDurationSec,
      recordedCrashEnvironment: cfg.crashEnvironment,
      winnerSeed,
      recordedWinningSeats: ["1A", "1B", "1C"],
    });
    assert.equal(tamperedReport.verified, false);
  });

  it("matches the 15-second Solidity lifecycle vector", () => {
    const id = toFlightIdBytes32("flight-test-1");
    const assigned = assignSeatsDeterministic({
      flightIdBytes32: id,
      seatSeed: toHex(0x1111, { size: 32 }),
      capacity: 12,
      pseudonymHashes: roster.slice(0, 6),
    });
    const labels = generateSeatLabels(12);
    assert.deepEqual(
      assigned.map(({ seat }) => labels.indexOf(seat)),
      [7, 0, 3, 8, 11, 9]
    );
    const config = deriveFlightConfiguration({
      flightIdBytes32: id,
      flightSeed: toHex(0x2222, { size: 32 }),
    });
    assert.equal(config.flightDurationSec, 15);
  });

  it("selects two winners from a six-person roster", () => {
    const fixedFlightId = toFlightIdBytes32("vector-flight-1");
    const fixedRoster = [
      derivePseudonymHash(fixedFlightId, "alice"),
      derivePseudonymHash(fixedFlightId, "bob"),
      derivePseudonymHash(fixedFlightId, "carol"),
      derivePseudonymHash(fixedFlightId, "dave"),
      derivePseudonymHash(fixedFlightId, "eve"),
      derivePseudonymHash(fixedFlightId, "frank"),
    ];
    const fixedSeed = "0x1111111111111111111111111111111111111111111111111111111111111111" as const;
    const assigned = assignSeatsDeterministic({
      flightIdBytes32: fixedFlightId,
      seatSeed: fixedSeed,
      capacity: 12,
      pseudonymHashes: fixedRoster,
    });
    const winners = selectWinnersDeterministic({
      flightIdBytes32: fixedFlightId,
      winnerSeed: fixedSeed,
      occupiedSeats: assigned.map((a) => a.seat),
      survivorCount: 2,
      capacity: 12,
    });
    assert.equal(assigned.length, 6);
    assert.equal(winners.length, 2);
  });
});
