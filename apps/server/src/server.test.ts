import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { verifyFlightOutcome } from "@flight404/randomness";
import { DataStore } from "./database/store.js";
import { RoomManager } from "./game-engine/roomManager.js";
import { LockManager } from "./rooms/locks.js";

function createTestHarness(timingOverrides?: ConstructorParameters<typeof RoomManager>[3]) {
  const store = new DataStore();
  const locks = new LockManager();
  const events: Array<{ roomId: string; event: string; payload: unknown }> = [];
  const manager = new RoomManager(
    store,
    locks,
    {
      emitRoomEvent: (roomId, event, payload) => events.push({ roomId, event, payload }),
      emitRoomState: () => undefined,
      emitRoomList: () => undefined,
    },
    timingOverrides
  );
  manager.entropy.mockFaults = { delayMs: 25 };
  return { store, locks, events, manager };
}

async function waitForPhase(manager: RoomManager, roomId: string, target: string, timeoutMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const snap = manager.getRoomSnapshot(roomId);
    if (snap?.phase === target) return snap;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`Timed out waiting for phase ${target}; current=${manager.getRoomSnapshot(roomId)?.phase}`);
}

describe("Flight 404 Authoritative Server Integration", () => {
  it("runs a full multiplayer flight with atomic swaps, hidden duration, and verifiable winners", async () => {
    const { manager, locks, store } = createTestHarness({
      seatAssignmentRevealMs: 80,
      seatExchangeDurationMs: 400,
      seatsLockedPauseMs: 50,
      takeoffDurationMs: 80,
      maydayDurationMs: 80,
      crashDurationMs: 80,
      resultsRevealDurationMs: 80,
      overrideFlightDurationSecForTest: 1,
    });

    const host = { id: "p_host", displayName: "Captain", avatarId: "pilot" };
    const p2 = { id: "p_two", displayName: "Alice", avatarId: "nomad" };
    const p3 = { id: "p_three", displayName: "Bob", avatarId: "astro" };
    const p4 = { id: "p_four", displayName: "Carol", avatarId: "ace" };
    const p5 = { id: "p_five", displayName: "Dave", avatarId: "scout" };
    const p6 = { id: "p_six", displayName: "Eve", avatarId: "coder" };

    const room = manager.createRoom({ host, socketId: "s1", capacity: 12, survivorCount: 2 });
    manager.joinRoom({ roomIdOrCode: room.roomId, player: p2, socketId: "s2" });
    manager.joinRoom({ roomIdOrCode: room.roomId, player: p3, socketId: "s3" });
    manager.joinRoom({ roomIdOrCode: room.roomId, player: p4, socketId: "s4" });
    manager.joinRoom({ roomIdOrCode: room.roomId, player: p5, socketId: "s5" });
    manager.joinRoom({ roomIdOrCode: room.roomId, player: p6, socketId: "s6" });

    await manager.closeBoardingAndStart(room.roomId, host.id);

    const exSnap = await waitForPhase(manager, room.roomId, "SEAT_EXCHANGE");
    const hostSeatBefore = exSnap.passengers.find((p) => p.id === host.id)!.currentSeat!;
    const p2SeatBefore = exSnap.passengers.find((p) => p.id === p2.id)!.currentSeat!;
    const p3SeatBefore = exSnap.passengers.find((p) => p.id === p3.id)!.currentSeat!;

    // Unique seat assignment invariant
    assert.equal(new Set(exSnap.passengers.map((p) => p.currentSeat)).size, 6);

    // Concurrent exchange conflict test: host requests swap with p2 AND p3
    const req1 = await manager.requestSeatExchange({ roomId: room.roomId, requesterId: host.id, targetSeat: p2SeatBefore });
    const req2 = await manager.requestSeatExchange({ roomId: room.roomId, requesterId: host.id, targetSeat: p3SeatBefore });

    // Only one can succeed; the other must be invalidated
    await manager.respondSeatExchange({ roomId: room.roomId, playerId: p2.id, exchangeId: req1.id, accept: true });
    await assert.rejects(() =>
      manager.respondSeatExchange({ roomId: room.roomId, playerId: p3.id, exchangeId: req2.id, accept: true })
    );

    const afterSwap = manager.getRoomSnapshot(room.roomId)!;
    assert.equal(afterSwap.passengers.find((p) => p.id === host.id)!.currentSeat, p2SeatBefore);
    assert.equal(afterSwap.passengers.find((p) => p.id === p2.id)!.currentSeat, hostSeatBefore);

    // Simulate disconnect of p4 — must remain eligible!
    manager.handleDisconnect("s4");

    // Reconnect p4 — restores identity and seat
    const recon = manager.joinRoom({ roomIdOrCode: room.roomId, player: p4, socketId: "s4-new" });
    assert.equal(recon.passengers.find((p) => p.id === p4.id)!.connected, true);

    // During IN_FLIGHT, exact duration must be hidden from clients
    const inFlight = await waitForPhase(manager, room.roomId, "IN_FLIGHT", 4000);
    assert.equal(inFlight.revealedFlightDurationSec, null);

    // Wait for completion
    const completed = await waitForPhase(manager, room.roomId, "COMPLETED", 8000);
    assert.equal(completed.winningSeats.length, 2);
    assert.equal(new Set(completed.winningSeats).size, 2);
    const occupied = completed.passengers.map((p) => p.finalSeat);
    assert.ok(completed.winningSeats.every((s) => occupied.includes(s)));

    // Verify independent reproduction matches completely
    const bundle = manager.getVerificationBundleByFlightId(room.roomId)!;
    const report = verifyFlightOutcome({
      flightId: bundle.flightId,
      capacity: bundle.capacity,
      survivorCount: bundle.survivorCount,
      canonicalRoster: bundle.canonicalRoster as `0x${string}`[],
      rosterCommitment: bundle.rosterCommitment as `0x${string}` | null,
      seatSeed: bundle.entropyRequests.SEAT_ASSIGNMENT.seed as `0x${string}` | null,
      initialSeatAssignments: bundle.initialSeatAssignments.map((x) => ({
        pseudonymHash: x.pseudonymHash as `0x${string}`,
        seat: x.seat,
      })),
      initialSeatCommitment: bundle.initialSeatCommitment as `0x${string}` | null,
      finalSeatMapping: bundle.finalSeatMapping.map((x) => ({
        pseudonymHash: x.pseudonymHash as `0x${string}`,
        seat: x.seat,
      })),
      finalSeatCommitment: bundle.finalSeatCommitment as `0x${string}` | null,
      flightSeed: bundle.entropyRequests.FLIGHT_CONFIG.seed as `0x${string}` | null,
      recordedFlightDurationSec: bundle.flightDurationSec,
      recordedCrashEnvironment: bundle.crashEnvironment,
      winnerSeed: bundle.entropyRequests.WINNERS.seed as `0x${string}` | null,
      recordedWinningSeats: bundle.winningSeats,
    });
    // Because we overrode flightDurationSecForTest=1, duration check differs from 30-60s range; all other checks must pass!
    assert.equal(report.checks.find((c) => c.name === "Roster Commitment")?.passed, true);
    assert.equal(report.checks.find((c) => c.name === "Initial Seat Assignment & Commitment")?.passed, true);
    assert.equal(report.checks.find((c) => c.name === "Final Seat Mapping Commitment & Uniqueness")?.passed, true);
    assert.equal(report.checks.find((c) => c.name === "Winning Seats Selection")?.passed, true);

    manager.dispose();
    await locks.close();
    await store.close();
  });

  it("cancels cleanly without fake randomness when Entropy request fails", async () => {
    const { manager, locks, store } = createTestHarness();
    manager.entropy.mockFaults = { forceFail: true };

    const host = { id: "f_host", displayName: "Host", avatarId: "pilot" };
    const room = manager.createRoom({ host, socketId: "s1", capacity: 12, survivorCount: 1 });
    for (let i = 2; i <= 6; i++) {
      manager.joinRoom({
        roomIdOrCode: room.roomId,
        player: { id: `f_${i}`, displayName: `P${i}`, avatarId: "nomad" },
        socketId: `s${i}`,
      });
    }

    await manager.closeBoardingAndStart(room.roomId, host.id);
    const snap = manager.getRoomSnapshot(room.roomId)!;
    assert.equal(snap.phase, "CANCELLED");
    assert.equal(snap.entropyRequests.SEAT_ASSIGNMENT.status, "FAILED");
    assert.equal(snap.entropyRequests.SEAT_ASSIGNMENT.seed, null);

    manager.dispose();
    await locks.close();
    await store.close();
  });

  it("ignores duplicate Entropy callbacks and keeps rooms isolated", async () => {
    const { manager, locks, store } = createTestHarness({
      seatAssignmentRevealMs: 5000,
    });
    manager.entropy.mockFaults = { delayMs: 20, injectDuplicateCallback: true };

    const hostA = { id: "a_1", displayName: "A1", avatarId: "pilot" };
    const hostB = { id: "b_1", displayName: "B1", avatarId: "ace" };
    const roomA = manager.createRoom({ host: hostA, socketId: "sa1", capacity: 12, survivorCount: 1 });
    const roomB = manager.createRoom({ host: hostB, socketId: "sb1", capacity: 24, survivorCount: 2 });

    assert.notEqual(roomA.roomId, roomB.roomId);
    assert.notEqual(roomA.flightNumber, roomB.flightNumber);

    for (let i = 2; i <= 6; i++) {
      manager.joinRoom({
        roomIdOrCode: roomA.roomId,
        player: { id: `a_${i}`, displayName: `A${i}`, avatarId: "nomad" },
        socketId: `sa${i}`,
      });
    }
    await manager.closeBoardingAndStart(roomA.roomId, hostA.id);
    const assignedA = await waitForPhase(manager, roomA.roomId, "SEAT_ASSIGNMENT");
    const acceptedSeed = assignedA.entropyRequests.SEAT_ASSIGNMENT.seed;
    assert.ok(acceptedSeed);
    // Wait long enough for duplicate callback to fire
    await new Promise((r) => setTimeout(r, 260));
    assert.equal(
      manager.getRoomSnapshot(roomA.roomId)!.entropyRequests.SEAT_ASSIGNMENT.seed,
      acceptedSeed
    );
    // Room B must remain untouched in LOBBY
    assert.equal(manager.getRoomSnapshot(roomB.roomId)!.phase, "LOBBY");

    manager.dispose();
    await locks.close();
    await store.close();
  });
});
