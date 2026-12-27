import crypto from "node:crypto";
import type { Hex } from "viem";
import {
  ALGORITHM_VERSION,
  REMOVAL_MESSAGE,
  CRASH_DURATION_MS,
  DEFAULT_CAPACITY,
  DEFAULT_SURVIVORS,
  MAX_SURVIVORS,
  MAYDAY_DURATION_MS,
  MIN_PASSENGERS,
  MIN_SURVIVORS,
  RESULTS_REVEAL_DURATION_MS,
  SEAT_ASSIGNMENT_REVEAL_MS,
  SEAT_EXCHANGE_DURATION_MS,
  SEATS_LOCKED_PAUSE_MS,
  SUPPORTED_CAPACITIES,
  TAKEOFF_DURATION_MS,
  canTransition,
  type AircraftCapacity,
  type ChatMessage,
  type EntropyRequestRecord,
  type FlightCosmetics,
  type FlightHistoryEntry,
  type FlightResultEntry,
  type FlightStatusLabel,
  type GamePhase,
  type PlayerIdentity,
  type RandomnessPurpose,
  type RoomPassenger,
  type RoomStateSnapshot,
  type RoomSummary,
  type SeatExchangeRequest,
  type SpectatorInfo,
  type VerificationBundle,
} from "@flight404/game-types";
import {
  assignSeatsDeterministic,
  computeRosterCommitment,
  computeSeatMappingCommitment,
  deriveFlightConfiguration,
  derivePseudonymHash,
  generateSeatLabels,
  selectWinnersDeterministic,
  toFlightIdBytes32,
  type SeatMappingEntry,
} from "@flight404/randomness";
import {
  AVATAR_CATALOG,
  QUICK_REACTIONS,
  normalizeCapacityForRandomness,
  sanitizeText,
} from "@flight404/shared";
import { config } from "../config.js";
import type { DataStore } from "../database/store.js";
import { EntropyService, type EntropyCallbackPayload } from "../entropy/service.js";
import { LockManager } from "../rooms/locks.js";

const BOT_NAMES = [
  "Aria", "Orion", "Nova", "Zephyr", "Kairo", "Lyra",
  "Sora", "Vega", "Atlas", "Mira", "Echo", "Juno",
  "Riven", "Cleo", "Dante", "Freya", "Sol", "Taro",
  "Nyx", "Cora", "Leo", "Iris", "Axel", "Zara",
  "Finn", "Luna", "Kade", "Maya", "Owen", "Remy",
];

function emptyEntropyRecord(purpose: RandomnessPurpose, isMock: boolean): EntropyRequestRecord {
  return {
    purpose,
    provider: isMock ? "MOCK_LOCAL_DEV_PROVIDER" : config.pythEntropyProvider,
    sequenceNumber: "0",
    requestTxHash: null,
    fulfillmentTxHash: null,
    seed: null,
    status: "IDLE",
    requestedAt: null,
    fulfilledAt: null,
    isMock,
  };
}

interface InternalRoom {
  roomId: string;
  flightId: string;
  flightIdBytes32: Hex;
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
  flightStartedAt: number | null;
  actualFlightDurationSec: number | null;
  earliestWinnerRequestTime: number | null;
  cosmetics: FlightCosmetics;
  passengers: Map<string, RoomPassenger>;
  spectators: Map<string, SpectatorInfo>;
  pendingExchanges: Map<string, SeatExchangeRequest>;
  exchangeHistory: SeatExchangeRequest[];
  entropyRequests: Record<RandomnessPurpose, EntropyRequestRecord>;
  commitments: {
    rosterCommitment: Hex | null;
    initialSeatCommitment: Hex | null;
    finalSeatCommitment: Hex | null;
  };
  canonicalRoster: Hex[];
  initialSeatAssignments: SeatMappingEntry[];
  finalSeatMapping: SeatMappingEntry[];
  winningSeats: string[];
  results: FlightResultEntry[];
  chatMessages: ChatMessage[];
  timers: NodeJS.Timeout[];
  createdAt: number;
  completedAt: number | null;
  cancelReason?: string;
  errorMessage?: string;
  flightStatusLabel: FlightStatusLabel;
  removedPlayers: Set<string>;
  socketToPlayer: Map<string, string>;
}

export interface RoomEventEmitter {
  evictSocket?(roomId: string, socketId: string): void;
  emitRoomEvent(roomId: string, event: string, payload: unknown): void;
  emitRoomState(roomId: string, snapshot: RoomStateSnapshot): void;
  emitRoomList(rooms: RoomSummary[]): void;
}

export interface TimingConfig {
  seatAssignmentRevealMs?: number;
  seatExchangeDurationMs?: number;
  seatsLockedPauseMs?: number;
  takeoffDurationMs?: number;
  maydayDurationMs?: number;
  crashDurationMs?: number;
  resultsRevealDurationMs?: number;
}

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private flightCounter = 404;
  public readonly entropy: EntropyService;
  private readonly timings: Required<TimingConfig>;

  constructor(
    private readonly store: DataStore,
    private readonly locks: LockManager,
    private readonly emitter: RoomEventEmitter,
    timingOverrides?: TimingConfig
  ) {
    this.timings = {
      seatAssignmentRevealMs: timingOverrides?.seatAssignmentRevealMs ?? SEAT_ASSIGNMENT_REVEAL_MS,
      seatExchangeDurationMs: timingOverrides?.seatExchangeDurationMs ?? SEAT_EXCHANGE_DURATION_MS,
      seatsLockedPauseMs: timingOverrides?.seatsLockedPauseMs ?? SEATS_LOCKED_PAUSE_MS,
      takeoffDurationMs: timingOverrides?.takeoffDurationMs ?? TAKEOFF_DURATION_MS,
      maydayDurationMs: timingOverrides?.maydayDurationMs ?? MAYDAY_DURATION_MS,
      crashDurationMs: timingOverrides?.crashDurationMs ?? CRASH_DURATION_MS,
      resultsRevealDurationMs: timingOverrides?.resultsRevealDurationMs ?? RESULTS_REVEAL_DURATION_MS,
    };

    this.entropy = new EntropyService((payload) => this.handleEntropyCallback(payload));
  }

  private nextFlightNumber(): string {
    const num = this.flightCounter++;
    return `FL-${String(num).padStart(4, "0")}`;
  }

  private nextRoomCode(): string {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = crypto.randomBytes(6);
    let code = "";
    for (let i = 0; i < 6; i++) code += chars[bytes[i] % chars.length];
    return code;
  }

  private clearTimers(room: InternalRoom): void {
    for (const t of room.timers) clearTimeout(t);
    room.timers = [];
  }

  private schedule(room: InternalRoom, delayMs: number, fn: () => void | Promise<void>): void {
    const handle = setTimeout(() => {
      Promise.resolve(fn()).catch((err) => {
        console.error(`[RoomManager] Scheduled task failed for ${room.flightNumber}:`, err);
      });
    }, delayMs);
    room.timers.push(handle);
  }

  private transition(room: InternalRoom, next: GamePhase, deadlineMs?: number | null, startedAt = Date.now()): void {
    if (!canTransition(room.phase, next)) {
      throw new Error(`Invalid FSM transition: ${room.phase} -> ${next}`);
    }
    room.phase = next;
    room.phaseStartedAt = startedAt;
    room.phaseDeadlineAt = deadlineMs !== undefined ? deadlineMs : null;
  }

  private buildSnapshot(room: InternalRoom): RoomStateSnapshot {
    const isRevealOrLater =
      room.phase === "RESULTS" || room.phase === "COMPLETED" || room.phase === "CANCELLED";

    const passengers = [...room.passengers.values()].map((p) => ({
      ...p,
      stats: p.isBot ? undefined : this.store.getPlayerStats(p.id),
    }));

    return {
      roomId: room.roomId,
      flightId: room.flightId,
      flightNumber: room.flightNumber,
      roomCode: room.roomCode,
      roomName: room.roomName,
      isPrivate: room.isPrivate,
      hostId: room.hostId,
      gate: room.gate,
      capacity: room.capacity,
      survivorCount: room.survivorCount,
      phase: room.phase,
      phaseStartedAt: room.phaseStartedAt,
      phaseDeadlineAt: room.phaseDeadlineAt,
      serverTime: Date.now(),
      randomnessMode: this.entropy.mode,
      blockchainNetwork: config.chainName,
      contractAddress: config.flight404ContractAddress || null,
      contractFlightId: room.flightIdBytes32,
      algorithmVersion: ALGORITHM_VERSION,
      flightStatusLabel: room.flightStatusLabel,
      flightStartedAt: room.flightStartedAt,
      // CRITICAL: Never leak exact flight duration before the flight ends
      revealedFlightDurationSec: isRevealOrLater ? room.actualFlightDurationSec : null,
      cosmetics: room.cosmetics,
      passengers,
      spectators: [...room.spectators.values()],
      pendingExchanges: [...room.pendingExchanges.values()].filter((x) => x.status === "PENDING"),
      exchangeHistory: room.exchangeHistory.slice(-40),
      entropyRequests: {
        SEAT_ASSIGNMENT: { ...room.entropyRequests.SEAT_ASSIGNMENT },
        FLIGHT_CONFIG: { ...room.entropyRequests.FLIGHT_CONFIG, seed: isRevealOrLater ? room.entropyRequests.FLIGHT_CONFIG.seed : null },
        WINNERS: { ...room.entropyRequests.WINNERS },
      },
      commitments: { ...room.commitments },
      winningSeats: [...room.winningSeats],
      results: [...room.results],
      chatMessages: room.chatMessages.slice(-80),
      cancelReason: room.cancelReason,
      errorMessage: room.errorMessage,
    };
  }

  private broadcastState(room: InternalRoom): void {
    const snap = this.buildSnapshot(room);
    this.emitter.emitRoomState(room.roomId, snap);
    void this.locks.publishRoomSnapshot(room.roomId, snap);
  }

  private pushSystemChat(room: InternalRoom, message: string): void {
    const msg: ChatMessage = {
      id: `sys_${crypto.randomUUID()}`,
      flightId: room.flightId,
      playerId: "system",
      senderName: "Flight Control",
      avatarId: "pilot",
      message,
      isSystem: true,
      createdAt: Date.now(),
    };
    room.chatMessages.push(msg);
    if (room.chatMessages.length > 120) room.chatMessages = room.chatMessages.slice(-120);
    this.emitter.emitRoomEvent(room.roomId, "chat:message", msg);
  }

  listPublicRooms(): RoomSummary[] {
    const list: RoomSummary[] = [];
    for (const r of this.rooms.values()) {
      if (r.isPrivate) continue;
      if (r.phase === "CANCELLED" || r.phase === "COMPLETED") continue;
      const host = r.passengers.get(r.hostId);
      list.push({
        roomId: r.roomId,
        flightId: r.flightId,
        flightNumber: r.flightNumber,
        roomCode: r.roomCode,
        roomName: r.roomName,
        isPrivate: r.isPrivate,
        phase: r.phase,
        capacity: r.capacity,
        passengerCount: r.passengers.size,
        survivorCount: r.survivorCount,
        hostName: host?.displayName ?? "Captain",
        randomnessMode: this.entropy.mode,
        boardingDeadlineAt: r.phase === "LOBBY" ? r.phaseDeadlineAt : null,
        createdAt: r.createdAt,
      });
    }
    return list.sort((a, b) => b.createdAt - a.createdAt);
  }

  getRoomByCode(roomCode: string): InternalRoom | undefined {
    const upper = roomCode.trim().toUpperCase();
    for (const r of this.rooms.values()) {
      if (r.roomCode === upper || r.flightNumber.toUpperCase() === upper) return r;
    }
    return undefined;
  }

  getRoomSnapshot(roomId: string): RoomStateSnapshot | null {
    const room = this.rooms.get(roomId);
    return room ? this.buildSnapshot(room) : null;
  }

  createRoom(params: {
    host: PlayerIdentity;
    socketId: string;
    roomName?: string;
    isPrivate?: boolean;
    capacity?: AircraftCapacity;
    survivorCount?: number;
  }): RoomStateSnapshot {
    if (this.rooms.size >= config.maxRooms) {
      // Prune completed/cancelled rooms older than 10 minutes
      const cutoff = Date.now() - 10 * 60 * 1000;
      for (const [id, r] of this.rooms) {
        if ((r.phase === "COMPLETED" || r.phase === "CANCELLED") && r.createdAt < cutoff) {
          this.clearTimers(r);
          this.rooms.delete(id);
        }
      }
      if (this.rooms.size >= config.maxRooms) {
        throw new Error("Maximum active rooms reached. Please join an existing flight.");
      }
    }

    const capacity =
      params.capacity && SUPPORTED_CAPACITIES.includes(params.capacity)
        ? params.capacity
        : DEFAULT_CAPACITY;
    const survivorCount =
      params.survivorCount &&
      params.survivorCount >= MIN_SURVIVORS &&
      params.survivorCount <= MAX_SURVIVORS
        ? params.survivorCount
        : DEFAULT_SURVIVORS;

    const flightId = `flt_${crypto.randomUUID()}`;
    const flightIdBytes32 = toFlightIdBytes32(flightId);
    const flightNumber = this.nextFlightNumber();
    const roomId = flightId;
    const roomCode = this.nextRoomCode();
    const gateNum = ((this.flightCounter * 7) % 24) + 1;
    const gateLetter = ["A", "B", "C", "D"][this.flightCounter % 4];
    const isMock = this.entropy.mode === "MOCK";

    const room: InternalRoom = {
      roomId,
      flightId,
      flightIdBytes32,
      flightNumber,
      roomCode,
      roomName: sanitizeText(params.roomName || `${flightNumber} Express`, 40) || flightNumber,
      isPrivate: Boolean(params.isPrivate),
      hostId: params.host.id,
      gate: `${gateLetter}${gateNum}`,
      capacity,
      survivorCount,
      phase: "LOBBY",
      phaseStartedAt: Date.now(),
      phaseDeadlineAt: null,
      flightStartedAt: null,
      actualFlightDurationSec: null,
      earliestWinnerRequestTime: null,
      cosmetics: { crashEnvironment: "ocean", weather: "clear", timeOfDay: "dusk" },
      passengers: new Map(),
      spectators: new Map(),
      pendingExchanges: new Map(),
      exchangeHistory: [],
      entropyRequests: {
        SEAT_ASSIGNMENT: emptyEntropyRecord("SEAT_ASSIGNMENT", isMock),
        FLIGHT_CONFIG: emptyEntropyRecord("FLIGHT_CONFIG", isMock),
        WINNERS: emptyEntropyRecord("WINNERS", isMock),
      },
      commitments: {
        rosterCommitment: null,
        initialSeatCommitment: null,
        finalSeatCommitment: null,
      },
      canonicalRoster: [],
      initialSeatAssignments: [],
      finalSeatMapping: [],
      winningSeats: [],
      results: [],
      chatMessages: [],
      timers: [],
      createdAt: Date.now(),
      completedAt: null,
      flightStatusLabel: "Boarding",
      removedPlayers: new Set(),
      socketToPlayer: new Map(),
    };

    this.addOrReconnectPassenger(room, params.host, params.socketId, false);
    this.rooms.set(roomId, room);
    this.pushSystemChat(
      room,
      `Gate ${room.gate} is now open for ${room.flightNumber}. Waiting for at least ${MIN_PASSENGERS} passengers.`
    );
    this.emitter.emitRoomList(this.listPublicRooms());
    return this.buildSnapshot(room);
  }

  private addOrReconnectPassenger(
    room: InternalRoom,
    identity: PlayerIdentity,
    socketId: string,
    isBot: boolean
  ): RoomPassenger {
    const existing = room.passengers.get(identity.id);
    if (existing) {
      existing.connected = true;
      existing.displayName = identity.displayName;
      existing.avatarId = identity.avatarId;
      room.socketToPlayer.set(socketId, identity.id);
      return existing;
    }

    const passenger: RoomPassenger = {
      id: identity.id,
      pseudonymHash: derivePseudonymHash(room.flightIdBytes32, identity.id),
      displayName: identity.displayName,
      avatarId: identity.avatarId,
      isBot,
      isHost: identity.id === room.hostId,
      connected: true,
      originalSeat: null,
      finalSeat: null,
      currentSeat: null,
      survived: null,
      joinedAt: Date.now(),
    };
    room.passengers.set(identity.id, passenger);
    room.socketToPlayer.set(socketId, identity.id);
    if (!isBot) {
      this.store.upsertPlayer(identity.id, identity.displayName, identity.avatarId);
    }
    return passenger;
  }

  joinRoom(params: {
    roomIdOrCode: string;
    player: PlayerIdentity;
    socketId: string;
  }): RoomStateSnapshot {
    const room = this.rooms.get(params.roomIdOrCode) ?? this.getRoomByCode(params.roomIdOrCode);
    if (!room) throw new Error("Flight room not found.");

    if (room.removedPlayers.has(params.player.id)) throw new Error(REMOVAL_MESSAGE);
    // Allow reconnecting existing passengers at ANY phase
    if (room.passengers.has(params.player.id)) {
      const p = this.addOrReconnectPassenger(room, params.player, params.socketId, false);
      this.emitter.emitRoomEvent(room.roomId, "player:reconnected", { playerId: p.id, displayName: p.displayName });
      this.broadcastState(room);
      return this.buildSnapshot(room);
    }

    if (room.phase !== "LOBBY") {
      // Automatically join as spectator if boarding is closed
      return this.joinAsSpectator({ roomId: room.roomId, player: params.player, socketId: params.socketId });
    }

    if (room.passengers.size >= room.capacity) {
      throw new Error("Aircraft is at full capacity.");
    }

    const p = this.addOrReconnectPassenger(room, params.player, params.socketId, false);
    this.emitter.emitRoomEvent(room.roomId, "player:joined", { player: p });
    this.pushSystemChat(room, `${p.displayName} boarded ${room.flightNumber}.`);
    this.broadcastState(room);
    this.emitter.emitRoomList(this.listPublicRooms());
    return this.buildSnapshot(room);
  }

  joinAsSpectator(params: { roomId: string; player: PlayerIdentity; socketId: string }): RoomStateSnapshot {
    const room = this.rooms.get(params.roomId) ?? this.getRoomByCode(params.roomId);
    if (!room) throw new Error("Flight room not found.");
    if (room.removedPlayers.has(params.player.id)) throw new Error(REMOVAL_MESSAGE);
    room.spectators.set(params.player.id, {
      id: params.player.id,
      displayName: params.player.displayName,
      avatarId: params.player.avatarId,
      connected: true,
    });
    room.socketToPlayer.set(params.socketId, params.player.id);
    this.broadcastState(room);
    return this.buildSnapshot(room);
  }

  async kickPlayer(roomId: string, hostId: string, playerId: string, socketId: string): Promise<void> {
    await this.locks.withLock(`room:${roomId}`, () => {
      const room = this.rooms.get(roomId);
      if (!room || hostId !== room.hostId || room.socketToPlayer.get(socketId) !== hostId)
        throw new Error("Only the current host can remove passengers.");
      if (room.phase !== "LOBBY" || room.commitments.rosterCommitment)
        throw new Error("Boarding is closed. The roster is locked.");
      if (playerId === hostId) throw new Error("You cannot remove yourself.");
      if (!room.passengers.has(playerId)) throw new Error("Passenger has already left.");

      room.removedPlayers.add(playerId);
      room.passengers.delete(playerId);
      room.spectators.delete(playerId);
      for (const [id, owner] of room.socketToPlayer) {
        if (owner !== playerId) continue;
        room.socketToPlayer.delete(id);
        this.emitter.evictSocket?.(roomId, id);
      }
      this.emitter.emitRoomEvent(roomId, "room:passenger-removed", { roomId, playerId });
      this.broadcastState(room);
      this.emitter.emitRoomList(this.listPublicRooms());
    });
  }

  leaveRoom(roomId: string, playerId: string, socketId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.socketToPlayer.delete(socketId);

    if (room.spectators.has(playerId)) {
      room.spectators.delete(playerId);
      this.broadcastState(room);
      return;
    }

    const passenger = room.passengers.get(playerId);
    if (!passenger) return;

    if (room.phase === "LOBBY") {
      room.passengers.delete(playerId);
      this.emitter.emitRoomEvent(room.roomId, "player:left", { playerId });
      if (room.passengers.size === 0) {
        this.clearTimers(room);
        this.rooms.delete(roomId);
        this.emitter.emitRoomList(this.listPublicRooms());
        return;
      }
      if (room.hostId === playerId) {
        const nextHost = [...room.passengers.values()].find((x) => !x.isBot) ?? [...room.passengers.values()][0];
        if (nextHost) {
          room.hostId = nextHost.id;
          nextHost.isHost = true;
        }
      }
      this.broadcastState(room);
      this.emitter.emitRoomList(this.listPublicRooms());
    } else {
      // After boarding closes, player stays in the roster and remains eligible!
      passenger.connected = false;
      this.emitter.emitRoomEvent(room.roomId, "player:disconnected", { playerId });
      this.broadcastState(room);
    }
  }

  handleDisconnect(socketId: string): void {
    for (const room of this.rooms.values()) {
      const playerId = room.socketToPlayer.get(socketId);
      if (!playerId) continue;
      room.socketToPlayer.delete(socketId);
      if ([...room.socketToPlayer.values()].includes(playerId)) continue;

      const spectator = room.spectators.get(playerId);
      if (spectator) {
        spectator.connected = false;
        this.broadcastState(room);
        continue;
      }
      const p = room.passengers.get(playerId);
      if (p) {
        p.connected = false;
        this.emitter.emitRoomEvent(room.roomId, "player:disconnected", { playerId });
        this.broadcastState(room);
      }
    }
  }

  configureRoom(params: {
    roomId: string;
    playerId: string;
    capacity?: AircraftCapacity;
    survivorCount?: number;
    roomName?: string;
  }): RoomStateSnapshot {
    const room = this.rooms.get(params.roomId);
    if (!room) throw new Error("Flight room not found.");
    if (room.hostId !== params.playerId) throw new Error("Only the host can configure the flight.");
    if (room.phase !== "LOBBY") throw new Error("Flight configuration is locked after boarding closes.");

    if (params.capacity !== undefined) {
      if (!SUPPORTED_CAPACITIES.includes(params.capacity)) throw new Error("Unsupported aircraft capacity.");
      if (params.capacity < room.passengers.size) {
        throw new Error("Capacity cannot be smaller than current passenger count.");
      }
      room.capacity = params.capacity;
    }
    if (params.survivorCount !== undefined) {
      if (params.survivorCount < MIN_SURVIVORS || params.survivorCount > MAX_SURVIVORS) {
        throw new Error(`Survivors must be between ${MIN_SURVIVORS} and ${MAX_SURVIVORS}.`);
      }
      room.survivorCount = params.survivorCount;
    }
    if (params.roomName !== undefined) {
      room.roomName = sanitizeText(params.roomName, 40) || room.flightNumber;
    }

    this.broadcastState(room);
    this.emitter.emitRoomList(this.listPublicRooms());
    return this.buildSnapshot(room);
  }

  addDevBots(roomId: string, requesterId: string, count: number): RoomStateSnapshot {
    if (!config.allowDevBots || this.entropy.mode !== "MOCK") {
      throw new Error("Test bots are only permitted in MOCK development mode.");
    }
    const room = this.rooms.get(roomId);
    if (!room) throw new Error("Flight room not found.");
    if (room.hostId !== requesterId) throw new Error("Only the host can add test passengers.");
    if (room.phase !== "LOBBY") throw new Error("Cannot add passengers after boarding closes.");

    const available = room.capacity - room.passengers.size;
    const toAdd = Math.max(0, Math.min(count, available));
    let added = 0;

    for (let i = 0; i < toAdd; i++) {
      const idx = room.passengers.size + 1;
      const baseName = BOT_NAMES[(idx + i * 3) % BOT_NAMES.length];
      const avatar = AVATAR_CATALOG[idx % AVATAR_CATALOG.length];
      const botId = `bot_${room.roomId.slice(-6)}_${idx}_${crypto.randomBytes(2).toString("hex")}`;
      this.addOrReconnectPassenger(
        room,
        { id: botId, displayName: `${baseName} [TEST]`, avatarId: avatar.id, isBot: true },
        `bot-sock-${botId}`,
        true
      );
      added++;
    }

    if (added > 0) {
      this.pushSystemChat(room, `Added ${added} labeled test passenger(s) for local development.`);
      this.broadcastState(room);
      this.emitter.emitRoomList(this.listPublicRooms());
    }
    return this.buildSnapshot(room);
  }

  async closeBoardingAndStart(roomId: string, requesterId: string): Promise<void> {
    await this.locks.withLock(`room:${roomId}`, async () => {
      const room = this.rooms.get(roomId);
      if (!room) throw new Error("Flight room not found.");
      if (room.hostId !== requesterId) throw new Error("Only the host can close boarding.");
      if (room.phase !== "LOBBY") throw new Error("Boarding is already closed.");
      if (room.passengers.size < MIN_PASSENGERS) {
        throw new Error(`At least ${MIN_PASSENGERS} passengers are required to depart.`);
      }
      if (room.survivorCount >= room.passengers.size) {
        throw new Error("Survivor count must be smaller than passenger count.");
      }

      // Freeze roster & lock config
      const sortedPseudonyms = [...room.passengers.values()]
        .map((p) => p.pseudonymHash as Hex)
        .sort((a, b) => a.localeCompare(b));
      room.canonicalRoster = sortedPseudonyms;
      room.commitments.rosterCommitment = computeRosterCommitment(sortedPseudonyms);

      this.transition(room, "BOARDING_CLOSED", null);
      this.emitter.emitRoomEvent(room.roomId, "boarding:closed", {
        flightId: room.flightId,
        passengerCount: room.passengers.size,
        rosterCommitment: room.commitments.rosterCommitment,
      });
      this.pushSystemChat(
        room,
        `Boarding closed! ${room.passengers.size} passengers locked on manifest. Requesting verifiable seat randomness...`
      );
      this.broadcastState(room);
      this.emitter.emitRoomList(this.listPublicRooms());

      // Submit on-chain roster commitment when in PYTH_ENTROPY mode
      try {
        await this.entropy.submitRosterOnChain({
          flightIdBytes32: room.flightIdBytes32,
          capacity: room.capacity,
          survivorCount: room.survivorCount,
          sortedPseudonyms,
        });
      } catch (err) {
        room.cancelReason = `On-chain roster commitment failed: ${err instanceof Error ? err.message : String(err)}`;
        this.transition(room, "CANCELLED");
        this.broadcastState(room);
        return;
      }

      // Move to Request A: Seat assignment randomness
      this.transition(room, "SEAT_RANDOMNESS_PENDING");
      const req = await this.entropy.requestRandomness({
        flightId: room.flightId,
        flightIdBytes32: room.flightIdBytes32,
        purpose: "SEAT_ASSIGNMENT",
      });
      room.entropyRequests.SEAT_ASSIGNMENT = req;
      this.emitter.emitRoomEvent(room.roomId, "entropy:requested", req);

      if (req.status === "FAILED") {
        this.emitter.emitRoomEvent(room.roomId, "entropy:failed", req);
        room.cancelReason = req.errorMessage ?? "Seat randomness request failed. No fallback randomness used.";
        this.transition(room, "CANCELLED");
      }
      this.broadcastState(room);
    });
  }

  private async finalizeSeed(room: InternalRoom, stage: Parameters<EntropyService["finalizeSeed"]>[1]) {
    try {
      await this.entropy.finalizeSeed(room.flightIdBytes32, stage);
      return true;
    } catch {
      room.cancelReason = "Could not verify on-chain finalization of " + stage.purpose;
      this.transition(room, "CANCELLED");
      this.broadcastState(room);
      return false;
    }
  }

  async handleEntropyCallback(payload: EntropyCallbackPayload): Promise<void> {
    await this.locks.withLock(`room:${payload.flightId}`, async () => {
      const room = this.rooms.get(payload.flightId);
      if (!room) return;

      const existing = room.entropyRequests[payload.purpose];
      // Prevent duplicate callbacks from overwriting an accepted seed!
      if (existing.status === "FULFILLED" && existing.seed) {
        console.warn(
          `[RoomManager] Duplicate Entropy callback ignored for ${room.flightNumber} (${payload.purpose})`
        );
        return;
      }

      if (payload.purpose === "SEAT_ASSIGNMENT" && room.phase === "SEAT_RANDOMNESS_PENDING") {
        existing.status = "FULFILLED";
        existing.seed = payload.seed;
        existing.sequenceNumber = payload.sequenceNumber;
        existing.provider = payload.provider;
        existing.fulfillmentTxHash = payload.fulfillmentTxHash;
        existing.fulfilledAt = Date.now();
        this.emitter.emitRoomEvent(room.roomId, "entropy:fulfilled", existing);

        const paddedCap = normalizeCapacityForRandomness(room.capacity);
        const assigned = assignSeatsDeterministic({
          flightIdBytes32: room.flightIdBytes32,
          seatSeed: payload.seed,
          capacity: paddedCap,
          pseudonymHashes: room.canonicalRoster,
        });

        room.initialSeatAssignments = assigned;
        room.commitments.initialSeatCommitment = computeSeatMappingCommitment(assigned, paddedCap);

        const labels = generateSeatLabels(paddedCap);
        if (
          !(await this.finalizeSeed(room, {
            purpose: "SEAT_ASSIGNMENT",
            roster: room.canonicalRoster,
            indices: assigned.map((p) => labels.indexOf(p.seat)),
            commitment: room.commitments.initialSeatCommitment,
          }))
        )
          return;
        const seatByHash = new Map(assigned.map((e) => [e.pseudonymHash.toLowerCase(), e.seat]));
        for (const p of room.passengers.values()) {
          const seat = seatByHash.get(p.pseudonymHash.toLowerCase()) ?? null;
          p.originalSeat = seat;
          p.currentSeat = seat;
          p.finalSeat = seat;
        }

        const revealDeadline = Date.now() + this.timings.seatAssignmentRevealMs;
        this.transition(room, "SEAT_ASSIGNMENT", revealDeadline);
        this.emitter.emitRoomEvent(room.roomId, "seat:assigned", {
          assignments: assigned,
          initialSeatCommitment: room.commitments.initialSeatCommitment,
        });
        this.pushSystemChat(room, "Seats have been assigned! Inspect your boarding pass.");
        this.broadcastState(room);

        this.schedule(room, this.timings.seatAssignmentRevealMs, () => this.openSeatExchange(room.roomId));
        return;
      }

      if (payload.purpose === "FLIGHT_CONFIG" && room.phase === "FLIGHT_RANDOMNESS_PENDING") {
        existing.status = "FULFILLED";
        existing.seed = payload.seed;
        existing.sequenceNumber = payload.sequenceNumber;
        existing.provider = payload.provider;
        existing.fulfillmentTxHash = payload.fulfillmentTxHash;
        existing.fulfilledAt = Date.now();
        this.emitter.emitRoomEvent(room.roomId, "entropy:fulfilled", { ...existing, seed: null });

        const derived = deriveFlightConfiguration({
          flightIdBytes32: room.flightIdBytes32,
          flightSeed: payload.seed,
        });
        if (
          !(await this.finalizeSeed(room, {
            purpose: "FLIGHT_CONFIG",
            duration: derived.flightDurationSec,
            delay: BigInt(Math.ceil(this.timings.takeoffDurationMs / 1000)),
          }))
        )
          return;
        room.actualFlightDurationSec = derived.flightDurationSec;
        room.cosmetics = {
          crashEnvironment: derived.crashEnvironment,
          weather: derived.weather,
          timeOfDay: derived.timeOfDay,
        };

        const takeoffDeadline = Date.now() + this.timings.takeoffDurationMs;
        room.earliestWinnerRequestTime = takeoffDeadline + room.actualFlightDurationSec * 1000;
        room.flightStatusLabel = "Departed";
        this.transition(room, "TAKEOFF", takeoffDeadline);
        this.emitter.emitRoomEvent(room.roomId, "flight:takeoff", {
          gate: room.gate,
          startedAt: room.phaseStartedAt,
          deadlineAt: takeoffDeadline,
        });
        this.pushSystemChat(
          room,
          "Captain speaking: Ladies and gentlemen, welcome aboard Flight 404. Please fasten your seatbelts."
        );
        this.broadcastState(room);

        this.schedule(room, this.timings.takeoffDurationMs, () => this.startInFlight(room.roomId));
        return;
      }

      if (payload.purpose === "WINNERS" && room.phase === "WINNER_RANDOMNESS_PENDING") {
        existing.status = "FULFILLED";
        existing.seed = payload.seed;
        existing.sequenceNumber = payload.sequenceNumber;
        existing.provider = payload.provider;
        existing.fulfillmentTxHash = payload.fulfillmentTxHash;
        existing.fulfilledAt = Date.now();
        this.emitter.emitRoomEvent(room.roomId, "entropy:fulfilled", existing);

        const paddedCap = normalizeCapacityForRandomness(room.capacity);
        const occupiedSeats = room.finalSeatMapping.map((m) => m.seat);
        const winningSeats = selectWinnersDeterministic({
          flightIdBytes32: room.flightIdBytes32,
          winnerSeed: payload.seed,
          occupiedSeats,
          survivorCount: room.survivorCount,
          capacity: paddedCap,
        });
        const labels = generateSeatLabels(paddedCap);
        if (
          !(await this.finalizeSeed(room, {
            purpose: "WINNERS",
            indices: winningSeats.map((seat) => labels.indexOf(seat)),
          }))
        )
          return;
        room.winningSeats = winningSeats;
        const winSet = new Set(winningSeats);

        const exchangeCountByPlayer = new Map<string, number>();
        for (const ex of room.exchangeHistory) {
          if (ex.status === "ACCEPTED") {
            exchangeCountByPlayer.set(ex.requesterId, (exchangeCountByPlayer.get(ex.requesterId) ?? 0) + 1);
            exchangeCountByPlayer.set(ex.receiverId, (exchangeCountByPlayer.get(ex.receiverId) ?? 0) + 1);
          }
        }

        const rawResults: FlightResultEntry[] = [];
        for (const p of room.passengers.values()) {
          const orig = p.originalSeat ?? "";
          const fin = p.finalSeat ?? "";
          const survived = winSet.has(fin);
          const originalSeatSurvived = winSet.has(orig);
          p.survived = survived;
          rawResults.push({
            playerId: p.id,
            displayName: p.displayName,
            avatarId: p.avatarId,
            isBot: p.isBot,
            originalSeat: orig,
            finalSeat: fin,
            survived,
            originalSeatSurvived,
            tradedAwaySurvival: !survived && originalSeatSurvived && orig !== fin,
            savedByExchange: survived && !originalSeatSurvived && orig !== fin,
            unlockedAchievements: [],
          });
        }

        const now = Date.now();
        room.completedAt = now;
        const bundle = this.buildVerificationBundle(room);
        const historyEntry: FlightHistoryEntry = {
          flightId: room.flightId,
          flightNumber: room.flightNumber,
          roomName: room.roomName,
          capacity: room.capacity,
          passengerCount: room.passengers.size,
          survivorCount: room.survivorCount,
          phase: "COMPLETED",
          randomnessMode: this.entropy.mode,
          winningSeats: [...winningSeats],
          survivorNames: rawResults.filter((r) => r.survived).map((r) => r.displayName),
          crashEnvironment: room.cosmetics.crashEnvironment,
          flightDurationSec: room.actualFlightDurationSec,
          createdAt: room.createdAt,
          completedAt: now,
        };

        const unlockedMap = this.store.recordCompletedFlight({
          history: historyEntry,
          bundle,
          results: rawResults,
          exchangeCountsByPlayer: exchangeCountByPlayer,
        });

        for (const r of rawResults) {
          r.unlockedAchievements = unlockedMap.get(r.playerId) ?? [];
        }
        room.results = rawResults;

        const revealDeadline = now + this.timings.resultsRevealDurationMs;
        this.transition(room, "RESULTS", revealDeadline);
        this.emitter.emitRoomEvent(room.roomId, "flight:results", {
          winningSeats,
          results: rawResults,
          flightDurationSec: room.actualFlightDurationSec,
        });
        this.broadcastState(room);

        this.schedule(room, this.timings.resultsRevealDurationMs, () => this.completeFlight(room.roomId));
      }
    });
  }

  private async openSeatExchange(roomId: string): Promise<void> {
    await this.locks.withLock(`room:${roomId}`, () => {
      const room = this.rooms.get(roomId);
      if (!room || room.phase !== "SEAT_ASSIGNMENT") return;
      const deadline = Date.now() + this.timings.seatExchangeDurationMs;
      this.transition(room, "SEAT_EXCHANGE", deadline);
      this.pushSystemChat(
        room,
        `Seat exchange window is open for ${Math.round(this.timings.seatExchangeDurationMs / 1000)} seconds! Click any passenger seat to negotiate a swap.`
      );
      this.broadcastState(room);

      this.schedule(room, this.timings.seatExchangeDurationMs, () => this.lockSeatsAndRequestFlight(roomId));
    });
  }

  async requestSeatExchange(params: {
    roomId: string;
    requesterId: string;
    targetSeat: string;
    receiverId?: string;
  }): Promise<SeatExchangeRequest> {
    return this.locks.withLock(`room:${params.roomId}`, () => {
      const room = this.rooms.get(params.roomId);
      if (!room) throw new Error("Flight room not found.");
      if (room.phase !== "SEAT_EXCHANGE") throw new Error("Seat exchange window is not open.");
      if (room.phaseDeadlineAt && Date.now() >= room.phaseDeadlineAt) {
        throw new Error("Seat exchange deadline has passed.");
      }

      const requester = room.passengers.get(params.requesterId);
      if (!requester || !requester.currentSeat) throw new Error("You are not seated on this flight.");

      const target = [...room.passengers.values()].find((p) => p.currentSeat === params.targetSeat);
      if (!target || !target.currentSeat) throw new Error("Seat is empty or unavailable for exchange.");
      if (target.id === requester.id) throw new Error("Cannot exchange seats with yourself.");

      if (params.receiverId && params.receiverId !== target.id) throw new Error("That seat has changed hands.");
      if (!target.connected || target.isBot) throw new Error("This passenger cannot respond to a swap.");
      // Reserve both passengers under the same room lock used by accept, cancel and seat lock.
      for (const ex of room.pendingExchanges.values()) {
        if ([ex.requesterId, ex.receiverId].some((id) => id === requester.id || id === target.id))
          throw new Error("One of you already has a pending swap.");
      }

      const req: SeatExchangeRequest = {
        id: `ex_${crypto.randomUUID()}`,
        flightId: room.flightId,
        requesterId: requester.id,
        requesterName: requester.displayName,
        requesterSeat: requester.currentSeat,
        receiverId: target.id,
        receiverName: target.displayName,
        receiverSeat: target.currentSeat,
        status: "PENDING",
        createdAt: Date.now(),
        resolvedAt: null,
      };
      room.pendingExchanges.set(req.id, req);
      this.emitter.emitRoomEvent(room.roomId, "seat:exchange:incoming", req);
      this.broadcastState(room);
      return req;
    });
  }

  async respondSeatExchange(params: {
    roomId: string;
    playerId: string;
    exchangeId: string;
    accept: boolean;
    cancel?: boolean;
  }): Promise<SeatExchangeRequest> {
    return this.locks.withLock(`room:${params.roomId}`, () => {
      const room = this.rooms.get(params.roomId);
      if (!room) throw new Error("Flight room not found.");
      if (room.phase !== "SEAT_EXCHANGE") throw new Error("Seat exchange window is closed.");
      if (room.phaseDeadlineAt && Date.now() >= room.phaseDeadlineAt) {
        throw new Error("Seat exchange deadline has passed.");
      }

      const req = room.pendingExchanges.get(params.exchangeId);
      if (!req || req.status !== "PENDING") throw new Error("Exchange request is no longer active.");
      if (params.cancel) {
        if (params.playerId !== req.requesterId) throw new Error("Only the requester can cancel this swap.");
        req.status = "CANCELLED";
        req.resolvedAt = Date.now();
        room.pendingExchanges.delete(req.id);
        room.exchangeHistory.push(req);
        this.emitter.emitRoomEvent(room.roomId, "seat:exchange:updated", req);
        this.broadcastState(room);
        return req;
      }
      if (req.receiverId !== params.playerId) throw new Error("Only the receiving passenger can respond.");

      const requester = room.passengers.get(req.requesterId);
      const receiver = room.passengers.get(req.receiverId);
      if (!requester || !receiver) throw new Error("Passenger not found.");

      // Verify seats have not changed since request creation (stale check)
      if (requester.currentSeat !== req.requesterSeat || receiver.currentSeat !== req.receiverSeat) {
        req.status = "INVALIDATED";
        req.resolvedAt = Date.now();
        req.reason = "Seat ownership changed";
        room.pendingExchanges.delete(req.id);
        room.exchangeHistory.push(req);
        this.broadcastState(room);
        throw new Error("Request expired because one of the seats changed.");
      }

      if (!params.accept) {
        req.status = "REJECTED";
        req.resolvedAt = Date.now();
        room.pendingExchanges.delete(req.id);
        room.exchangeHistory.push(req);
        this.emitter.emitRoomEvent(room.roomId, "seat:exchange:updated", req);
        this.broadcastState(room);
        return req;
      }

      // Atomic seat swap
      const seatA = requester.currentSeat;
      const seatB = receiver.currentSeat;
      requester.currentSeat = seatB;
      requester.finalSeat = seatB;
      receiver.currentSeat = seatA;
      receiver.finalSeat = seatA;

      req.status = "ACCEPTED";
      req.resolvedAt = Date.now();
      room.pendingExchanges.delete(req.id);
      room.exchangeHistory.push(req);

      this.emitter.emitRoomEvent(room.roomId, "seat:exchange:completed", req);
      this.pushSystemChat(
        room,
        `${requester.displayName} (${seatA}) and ${receiver.displayName} (${seatB}) swapped seats!`
      );
      this.broadcastState(room);
      return req;
    });
  }

  private async lockSeatsAndRequestFlight(roomId: string): Promise<void> {
    await this.locks.withLock(`room:${roomId}`, async () => {
      const room = this.rooms.get(roomId);
      if (!room || room.phase !== "SEAT_EXCHANGE") return;

      // Expire all outstanding requests
      const now = Date.now();
      for (const [id, ex] of room.pendingExchanges) {
        ex.status = "EXPIRED";
        ex.resolvedAt = now;
        room.pendingExchanges.delete(id);
        room.exchangeHistory.push(ex);
        this.emitter.emitRoomEvent(room.roomId, "seat:exchange:updated", ex);
      }
      this.emitter.emitRoomEvent(room.roomId, "seat:exchange:expired", { flightId: room.flightId });

      // Lock final seats permanently
      const paddedCap = normalizeCapacityForRandomness(room.capacity);
      const seatLabels = generateSeatLabels(paddedCap);
      const idxMap = new Map(seatLabels.map((s, i) => [s, i]));

      const finalMapping: SeatMappingEntry[] = [...room.passengers.values()].map((p) => {
        p.finalSeat = p.currentSeat;
        return { pseudonymHash: p.pseudonymHash as Hex, seat: p.finalSeat! };
      });
      finalMapping.sort((a, b) => (idxMap.get(a.seat) ?? 0) - (idxMap.get(b.seat) ?? 0));

      // Verify uniqueness invariant
      const uniqueSeats = new Set(finalMapping.map((m) => m.seat));
      if (uniqueSeats.size !== finalMapping.length) {
        throw new Error("CRITICAL INVARIANT VIOLATION: duplicate seat detected at lock!");
      }

      room.finalSeatMapping = finalMapping;
      room.commitments.finalSeatCommitment = computeSeatMappingCommitment(finalMapping, paddedCap);
      this.transition(room, "SEATS_LOCKED", now + this.timings.seatsLockedPauseMs);
      this.emitter.emitRoomEvent(room.roomId, "seat:locked", {
        finalSeatCommitment: room.commitments.finalSeatCommitment,
        finalSeatMapping: finalMapping,
      });
      this.pushSystemChat(room, "Cabin doors armed. All seats are now permanently locked.");
      this.broadcastState(room);

      this.schedule(room, this.timings.seatsLockedPauseMs, async () => {
        await this.locks.withLock(`room:${roomId}`, async () => {
          const r = this.rooms.get(roomId);
          if (!r || r.phase !== "SEATS_LOCKED") return;

          try {
            await this.entropy.commitFinalSeatsOnChain({
              flightIdBytes32: r.flightIdBytes32,
              pseudonymsSortedBySeat: r.finalSeatMapping.map((m) => m.pseudonymHash),
              sortedSeatIndices: r.finalSeatMapping.map((m) => idxMap.get(m.seat) ?? 0),
            });
          } catch (err) {
            r.cancelReason = `Final seat commitment failed: ${err instanceof Error ? err.message : String(err)}`;
            this.transition(r, "CANCELLED");
            this.broadcastState(r);
            return;
          }

          this.transition(r, "FLIGHT_RANDOMNESS_PENDING");
          const req = await this.entropy.requestRandomness({
            flightId: r.flightId,
            flightIdBytes32: r.flightIdBytes32,
            purpose: "FLIGHT_CONFIG",
          });
          r.entropyRequests.FLIGHT_CONFIG = req;
          this.emitter.emitRoomEvent(r.roomId, "entropy:requested", { ...req });

          if (req.status === "FAILED") {
            r.cancelReason = req.errorMessage ?? "Flight randomness request failed.";
            this.transition(r, "CANCELLED");
          }
          this.broadcastState(r);
        });
      });
    });
  }

  private async startInFlight(roomId: string): Promise<void> {
    await this.locks.withLock(`room:${roomId}`, () => {
      const room = this.rooms.get(roomId);
      if (!room || room.phase !== "TAKEOFF" || !room.actualFlightDurationSec) return;

      const durationMs = room.actualFlightDurationSec * 1000;
      room.flightStartedAt = Date.now();
      room.flightStatusLabel = "Climbing";
      // Do NOT send exact deadlineAt to clients during IN_FLIGHT!
      this.transition(room, "IN_FLIGHT", null, room.flightStartedAt);
      this.emitter.emitRoomEvent(room.roomId, "flight:started", {
        startedAt: room.flightStartedAt,
        status: "Climbing",
      });
      this.broadcastState(room);

      // Update flavor status indicators without revealing exact remaining duration
      this.schedule(room, 4_000, () => {
        if (room.phase === "IN_FLIGHT") {
          room.flightStatusLabel = "Cruising";
          this.broadcastState(room);
        }
      });
      this.schedule(room, 8_000, () => {
        if (room.phase === "IN_FLIGHT") {
          room.flightStatusLabel = "Entering cloud layer";
          this.broadcastState(room);
        }
      });
      this.schedule(room, 12_000, () => {
        if (room.phase === "IN_FLIGHT") {
          room.flightStatusLabel = "Turbulence ahead";
          this.broadcastState(room);
        }
      });

      const end = room.flightStartedAt + durationMs;
      this.schedule(room, Math.max(0, end - Date.now()), () => this.triggerMayday(roomId, end));
    });
  }

  private async triggerMayday(roomId: string, startedAt: number): Promise<void> {
    await this.locks.withLock(`room:${roomId}`, () => {
      const room = this.rooms.get(roomId);
      if (!room || room.phase !== "IN_FLIGHT") return;

      room.flightStatusLabel = "Emergency";
      const deadline = startedAt + this.timings.maydayDurationMs;
      this.transition(room, "MAYDAY", deadline, startedAt);
      this.emitter.emitRoomEvent(room.roomId, "flight:mayday", {
        startedAt: room.phaseStartedAt,
        deadlineAt: deadline,
      });
      this.pushSystemChat(room, "MAYDAY! MAYDAY! Severe turbulence detected — brace positions!");
      this.broadcastState(room);

      this.schedule(room, Math.max(0, deadline - Date.now()), () => this.triggerCrash(roomId));
    });
  }

  private async triggerCrash(roomId: string): Promise<void> {
    await this.locks.withLock(`room:${roomId}`, () => {
      const room = this.rooms.get(roomId);
      if (!room || room.phase !== "MAYDAY") return;

      room.flightStatusLabel = "Impact";
      const startedAt = room.phaseDeadlineAt ?? Date.now();
      const deadline = startedAt + this.timings.crashDurationMs;
      this.transition(room, "CRASH", deadline, startedAt);
      this.emitter.emitRoomEvent(room.roomId, "flight:crashed", {
        environment: room.cosmetics.crashEnvironment,
        startedAt: room.phaseStartedAt,
        deadlineAt: deadline,
      });
      this.broadcastState(room);

      this.schedule(room, Math.max(0, deadline - Date.now()), () => this.requestWinners(roomId));
    });
  }

  private async requestWinners(roomId: string): Promise<void> {
    await this.locks.withLock(`room:${roomId}`, async () => {
      const room = this.rooms.get(roomId);
      if (!room || room.phase !== "CRASH") return;

      room.flightStatusLabel = "Locating survivors";
      this.transition(room, "WINNER_RANDOMNESS_PENDING", null);
      this.pushSystemChat(
        room,
        "Locating survivors... Requesting fresh Pyth Entropy winner seed."
      );
      this.broadcastState(room);

      const req = await this.entropy.requestRandomness({
        flightId: room.flightId,
        flightIdBytes32: room.flightIdBytes32,
        purpose: "WINNERS",
      });
      room.entropyRequests.WINNERS = req;
      this.emitter.emitRoomEvent(room.roomId, "entropy:requested", req);

      if (req.status === "FAILED") {
        room.cancelReason = req.errorMessage ?? "Winner randomness request failed. No fake winners selected.";
        this.transition(room, "CANCELLED");
      }
      this.broadcastState(room);
    });
  }

  private async completeFlight(roomId: string): Promise<void> {
    await this.locks.withLock(`room:${roomId}`, () => {
      const room = this.rooms.get(roomId);
      if (!room || room.phase !== "RESULTS") return;
      this.transition(room, "COMPLETED", null);
      this.emitter.emitRoomEvent(room.roomId, "flight:completed", { flightId: room.flightId });
      this.broadcastState(room);
      this.emitter.emitRoomList(this.listPublicRooms());
    });
  }

  sendChatMessage(params: {
    roomId: string;
    playerId: string;
    message?: string;
    reactionId?: string;
  }): ChatMessage {
    const room = this.rooms.get(params.roomId);
    if (!room) throw new Error("Flight room not found.");
    const passenger = room.passengers.get(params.playerId);
    const spectator = room.spectators.get(params.playerId);
    const sender = passenger ?? spectator;
    if (!sender) throw new Error("Join the flight before chatting.");

    let text = "";
    let reaction: string | undefined;
    if (params.reactionId) {
      const r = QUICK_REACTIONS.find((x) => x.id === params.reactionId);
      if (!r) throw new Error("Unknown reaction.");
      reaction = `${r.emoji} ${r.label}`;
      text = reaction;
    } else {
      text = sanitizeText(params.message ?? "", 180);
      if (!text) throw new Error("Empty message.");
    }

    const msg: ChatMessage = {
      id: `msg_${crypto.randomUUID()}`,
      flightId: room.flightId,
      playerId: sender.id,
      senderName: sender.displayName,
      avatarId: sender.avatarId,
      message: text,
      reaction,
      createdAt: Date.now(),
    };
    room.chatMessages.push(msg);
    if (room.chatMessages.length > 120) room.chatMessages = room.chatMessages.slice(-120);
    this.emitter.emitRoomEvent(room.roomId, "chat:message", msg);
    if (reaction) {
      this.emitter.emitRoomEvent(room.roomId, "chat:reaction", msg);
    }
    return msg;
  }

  buildVerificationBundle(room: InternalRoom): VerificationBundle {
    const rosterDisplayMap: VerificationBundle["rosterDisplayMap"] = {};
    for (const p of room.passengers.values()) {
      rosterDisplayMap[p.pseudonymHash.toLowerCase()] = {
        displayName: p.displayName,
        avatarId: p.avatarId,
        isBot: p.isBot,
      };
    }

    const isBlockchainVerified =
      this.entropy.mode === "PYTH_ENTROPY" &&
      room.entropyRequests.SEAT_ASSIGNMENT.status === "FULFILLED" &&
      room.entropyRequests.FLIGHT_CONFIG.status === "FULFILLED" &&
      room.entropyRequests.WINNERS.status === "FULFILLED" &&
      !room.entropyRequests.WINNERS.isMock;

    const notes: string[] = [];
    if (this.entropy.mode === "MOCK") {
      notes.push(
        "MOCK RANDOMNESS — DEVELOPMENT MODE: Generated by a local deterministic test provider. Do NOT treat as blockchain-verified."
      );
    } else {
      notes.push(
        "Seeds generated on-chain via Pyth Entropy V2 commit-reveal callbacks. Anyone can reproduce seats, duration, and survivors independently."
      );
    }
    notes.push(
      "Off-chain multiplayer operations (room lobby, chat, exchange proposals) are coordinated by the authoritative game server. Seat assignments and final seat commitments are hashed cryptographically."
    );

    return {
      flightId: room.flightId,
      flightNumber: room.flightNumber,
      randomnessMode: this.entropy.mode,
      isBlockchainVerified,
      blockchainNetwork: config.chainName,
      chainId: config.chainId,
      explorerUrl: config.explorerUrl,
      contractAddress: config.flight404ContractAddress || null,
      contractFlightId: room.flightIdBytes32,
      pythEntropyAddress: config.pythEntropyAddress,
      provider: room.entropyRequests.WINNERS.provider || config.pythEntropyProvider,
      algorithmVersion: ALGORITHM_VERSION,
      capacity: room.capacity,
      passengerCount: room.passengers.size,
      survivorCount: room.survivorCount,
      earliestWinnerRequestTime: room.earliestWinnerRequestTime,
      flightDurationSec: room.actualFlightDurationSec,
      crashEnvironment: room.cosmetics.crashEnvironment,
      canonicalRoster: [...room.canonicalRoster],
      rosterDisplayMap,
      rosterCommitment: room.commitments.rosterCommitment,
      initialSeatCommitment: room.commitments.initialSeatCommitment,
      finalSeatCommitment: room.commitments.finalSeatCommitment,
      initialSeatAssignments: [...room.initialSeatAssignments],
      finalSeatMapping: [...room.finalSeatMapping],
      winningSeats: [...room.winningSeats],
      entropyRequests: {
        SEAT_ASSIGNMENT: { ...room.entropyRequests.SEAT_ASSIGNMENT },
        FLIGHT_CONFIG: { ...room.entropyRequests.FLIGHT_CONFIG },
        WINNERS: { ...room.entropyRequests.WINNERS },
      },
      createdAt: room.createdAt,
      completedAt: room.completedAt,
      status: room.phase,
      notes,
    };
  }

  getVerificationBundleByFlightId(flightId: string): VerificationBundle | null {
    const active = this.rooms.get(flightId);
    if (active) {
      if (active.phase === "RESULTS" || active.phase === "COMPLETED") {
        return this.buildVerificationBundle(active);
      }
      // Hide flight duration and flight seed during active flight so duration isn't trivially spoiled via REST
      const bundle = this.buildVerificationBundle(active);
      bundle.flightDurationSec = null;
      bundle.earliestWinnerRequestTime = null;
      bundle.entropyRequests.FLIGHT_CONFIG.seed = null;
      return bundle;
    }
    return this.store.getVerificationBundle(flightId);
  }

  dispose(): void {
    for (const r of this.rooms.values()) this.clearTimers(r);
  }
}
