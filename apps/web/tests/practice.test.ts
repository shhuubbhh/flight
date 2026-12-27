import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSeatLayout } from "@flight404/shared";
import { advance, practiceRoom, trade } from "../src/game/practice";

test("practice swaps are local and stop when seats lock", () => {
  const initial = advance(practiceRoom());
  const target = initial.passengers[1].currentSeat!;
  const swapped = trade(initial, target);
  assert.equal(swapped.passengers[0].currentSeat, target);
  assert.equal(swapped.passengers[1].currentSeat, initial.passengers[0].originalSeat);
  assert.equal(new Set(swapped.passengers.map((p) => p.currentSeat)).size, 12);
  const expired = { ...initial, phaseDeadlineAt: Date.now() - 1 };
  assert.equal(trade(expired, target), expired);
  let room = advance(swapped);
  assert.equal(trade(room, target), room);
  for (const phase of ["IN_FLIGHT", "MAYDAY", "CRASH", "RESULTS"]) {
    room = advance(room);
    assert.equal(room.phase, phase);
  }
  assert.ok(room.revealedFlightDurationSec! >= 15 && room.revealedFlightDurationSec! <= 20);
  assert.equal(room.results[0].finalSeat, target);
  assert.equal(room.results.filter((r) => r.survived).length, 3);
  assert.equal(new Set(room.winningSeats).size, 3);
  assert.ok(
    Object.values(room.entropyRequests).every((r) => r.status === "IDLE" && !r.seed && !r.requestTxHash),
  );
});

test("both maps can represent every assignable seat in a 100 passenger room", () => {
  assert.deepEqual(
    buildSeatLayout(100)
      .slice(-2)
      .map((s) => s.label),
    ["17E", "17F"],
  );
});
