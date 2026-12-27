import type { Server, Socket } from "socket.io";
import { z } from "zod";
import {
  SUPPORTED_CAPACITIES,
  REMOVAL_MESSAGE,
  type AircraftCapacity,
  type PlayerIdentity,
} from "@flight404/game-types";
import { createGuestSession, RateLimiter, verifyGuestToken } from "../security/auth.js";
import type { RoomManager } from "../game-engine/roomManager.js";

const authSchema = z.object({
  displayName: z.string().min(1).max(30),
  avatarId: z.string().min(1).max(24).default("pilot"),
  token: z.string().optional(),
});

const createRoomSchema = z.object({
  roomName: z.string().max(40).optional(),
  isPrivate: z.boolean().default(false),
  capacity: z
    .number()
    .refine((n): n is AircraftCapacity => (SUPPORTED_CAPACITIES as readonly number[]).includes(n))
    .optional(),
  survivorCount: z.number().int().min(1).max(5).optional(),
});

const joinRoomSchema = z.object({
  roomIdOrCode: z.string().min(2).max(80),
});

const configureRoomSchema = z.object({
  roomId: z.string().min(2),
  capacity: z
    .number()
    .refine((n): n is AircraftCapacity => (SUPPORTED_CAPACITIES as readonly number[]).includes(n))
    .optional(),
  survivorCount: z.number().int().min(1).max(5).optional(),
  roomName: z.string().max(40).optional(),
});

const roomIdSchema = z.object({
  roomId: z.string().min(2),
});

const addBotsSchema = z.object({
  roomId: z.string().min(2),
  count: z.number().int().min(1).max(30),
});

const exchangeReqSchema = z.object({
  roomId: z.string().min(2),
  receiverId: z.string().min(1).max(80).optional(),
  targetSeat: z.string().min(2).max(4),
});

const exchangeRespSchema = z.object({
  roomId: z.string().min(2),
  exchangeId: z.string().min(2),
  accept: z.boolean(),
});

const chatSchema = z.object({
  roomId: z.string().min(2),
  message: z.string().max(200).optional(),
  reactionId: z.string().max(24).optional(),
});

type AckFn = (res: { ok: boolean; data?: unknown; error?: string }) => void;

export function registerSocketHandlers(io: Server, roomManager: RoomManager): void {
  const rateLimiter = new RateLimiter();

  io.on("connection", (socket: Socket) => {
    let sessionPlayer: PlayerIdentity | null = null;
    socket.data.activeRoomId = null;

    const requirePlayer = (): PlayerIdentity => {
      if (!sessionPlayer) throw new Error("Please sign in as a guest passenger first.");
      return sessionPlayer;
    };

    const emitErr = (err: unknown, ack?: AckFn) => {
      const msg = err instanceof Error ? err.message : "Operation failed";
      if (ack) ack({ ok: false, error: msg });
      else socket.emit("error:event", { message: msg });
    };

    // Hydrate guest session if token provided in handshake
    const handshakeToken = socket.handshake.auth?.token as string | undefined;
    if (handshakeToken) {
      const verified = verifyGuestToken(handshakeToken);
      if (verified) sessionPlayer = verified;
    }

    socket.emit("room:list", roomManager.listPublicRooms());

    socket.on("time:sync", (clientSentAt: number, ack?: AckFn) => {
      const payload = { clientSentAt, serverTime: Date.now() };
      socket.emit("time:synced", payload);
      if (ack) ack({ ok: true, data: payload });
    });

    socket.on("auth:guest", (raw: unknown, ack?: AckFn) => {
      try {
        const parsed = authSchema.parse(raw);
        const existing = verifyGuestToken(parsed.token);
        if (socket.data.activeRoomId && existing?.id !== sessionPlayer?.id)
          throw new Error("Leave the flight before changing passengers.");
        const session = createGuestSession(parsed.displayName, parsed.avatarId, existing?.id);
        sessionPlayer = session.player;
        socket.emit("auth:session", session);
        if (ack) ack({ ok: true, data: session });
      } catch (err) {
        emitErr(err, ack);
      }
    });

    socket.on("room:create", (raw: unknown, ack?: AckFn) => {
      try {
        const player = requirePlayer();
        if (!rateLimiter.allow(`create:${player.id}`, 5, 30_000)) {
          throw new Error("Creating rooms too quickly. Please wait a moment.");
        }
        const parsed = createRoomSchema.parse(raw);
        if (socket.data.activeRoomId) {
          socket.leave(socket.data.activeRoomId);
          roomManager.leaveRoom(socket.data.activeRoomId, player.id, socket.id);
        }
        const snap = roomManager.createRoom({ host: player, socketId: socket.id, ...parsed });
        socket.data.activeRoomId = snap.roomId;
        socket.join(snap.roomId);
        socket.emit("room:state", snap);
        if (ack) ack({ ok: true, data: snap });
      } catch (err) {
        emitErr(err, ack);
      }
    });

    socket.on("room:join", (raw: unknown, ack?: AckFn) => {
      try {
        const player = requirePlayer();
        const parsed = joinRoomSchema.parse(raw);
        if (socket.data.activeRoomId) socket.leave(socket.data.activeRoomId);
        const snap = roomManager.joinRoom({
          roomIdOrCode: parsed.roomIdOrCode,
          player,
          socketId: socket.id,
        });
        socket.data.activeRoomId = snap.roomId;
        socket.join(snap.roomId);
        socket.emit("room:state", snap);
        if (ack) ack({ ok: true, data: snap });
      } catch (err) {
        emitErr(err, ack);
      }
    });

    socket.on("room:reconnect", (raw: unknown, ack?: AckFn) => {
      try {
        const player = requirePlayer();
        const parsed = roomIdSchema.parse(raw);
        const snap = roomManager.joinRoom({
          roomIdOrCode: parsed.roomId,
          player,
          socketId: socket.id,
        });
        socket.data.activeRoomId = snap.roomId;
        socket.join(snap.roomId);
        socket.emit("room:state", snap);
        if (ack) ack({ ok: true, data: snap });
      } catch (err) {
        if (err instanceof Error && err.message === REMOVAL_MESSAGE) {
          socket.emit("room:player-kicked", { roomId: roomIdSchema.parse(raw).roomId });
          ack?.({ ok: false, error: err.message });
        } else emitErr(err, ack);
      }
    });

    socket.on("spectator:join", (raw: unknown, ack?: AckFn) => {
      try {
        const player = requirePlayer();
        const parsed = roomIdSchema.parse(raw);
        const snap = roomManager.joinAsSpectator({
          roomId: parsed.roomId,
          player,
          socketId: socket.id,
        });
        socket.data.activeRoomId = snap.roomId;
        socket.join(snap.roomId);
        socket.emit("room:state", snap);
        if (ack) ack({ ok: true, data: snap });
      } catch (err) {
        emitErr(err, ack);
      }
    });

    socket.on("room:leave", (raw: unknown, ack?: AckFn) => {
      try {
        const player = requirePlayer();
        const parsed = roomIdSchema.parse(raw);
        socket.leave(parsed.roomId);
        roomManager.leaveRoom(parsed.roomId, player.id, socket.id);
        if (socket.data.activeRoomId === parsed.roomId) socket.data.activeRoomId = null;
        if (ack) ack({ ok: true });
      } catch (err) {
        emitErr(err, ack);
      }
    });

    socket.on("room:kick-player", async (raw: unknown, ack?: AckFn) => {
      try {
        const host = requirePlayer();
        const { roomId, playerId } = roomIdSchema.extend({ playerId: z.string().min(1).max(80) }).parse(raw);
        await roomManager.kickPlayer(roomId, host.id, playerId, socket.id);
        ack?.({ ok: true });
      } catch (err) {
        emitErr(err, ack);
      }
    });

    socket.on("room:configure", (raw: unknown, ack?: AckFn) => {
      try {
        const player = requirePlayer();
        const parsed = configureRoomSchema.parse(raw);
        const snap = roomManager.configureRoom({ playerId: player.id, ...parsed });
        if (ack) ack({ ok: true, data: snap });
      } catch (err) {
        emitErr(err, ack);
      }
    });

    socket.on("room:addBots", (raw: unknown, ack?: AckFn) => {
      try {
        const player = requirePlayer();
        const parsed = addBotsSchema.parse(raw);
        const snap = roomManager.addDevBots(parsed.roomId, player.id, parsed.count);
        if (ack) ack({ ok: true, data: snap });
      } catch (err) {
        emitErr(err, ack);
      }
    });

    socket.on("room:startBoardingClose", async (raw: unknown, ack?: AckFn) => {
      try {
        const player = requirePlayer();
        const parsed = roomIdSchema.parse(raw);
        await roomManager.closeBoardingAndStart(parsed.roomId, player.id);
        if (ack) ack({ ok: true });
      } catch (err) {
        emitErr(err, ack);
      }
    });

    socket.on("seat:exchange:request", async (raw: unknown, ack?: AckFn) => {
      try {
        const player = requirePlayer();
        if (!rateLimiter.allow(`swap:${player.id}`, 8, 10_000)) {
          throw new Error("Exchange requests rate-limited. Slow down slightly.");
        }
        const parsed = exchangeReqSchema.parse(raw);
        const req = await roomManager.requestSeatExchange({
          roomId: parsed.roomId,
          requesterId: player.id,
          targetSeat: parsed.targetSeat,
          receiverId: parsed.receiverId,
        });
        if (ack) ack({ ok: true, data: req });
      } catch (err) {
        emitErr(err, ack);
      }
    });

    const handleRespond = async (accept: boolean | "cancel", raw: unknown, ack?: AckFn) => {
      try {
        const player = requirePlayer();
        const parsed = exchangeRespSchema.parse({ ...(raw as object), accept: accept === true });
        const req = await roomManager.respondSeatExchange({
          roomId: parsed.roomId,
          playerId: player.id,
          exchangeId: parsed.exchangeId,
          accept: parsed.accept,
          cancel: accept === "cancel",
        });
        if (ack) ack({ ok: true, data: req });
      } catch (err) {
        emitErr(err, ack);
      }
    };

    socket.on("seat:exchange:cancel", (raw: unknown, ack?: AckFn) => void handleRespond("cancel", raw, ack));
    socket.on("seat:exchange:accept", (raw: unknown, ack?: AckFn) => void handleRespond(true, raw, ack));
    socket.on("seat:exchange:reject", (raw: unknown, ack?: AckFn) => void handleRespond(false, raw, ack));

    socket.on("chat:message", (raw: unknown, ack?: AckFn) => {
      try {
        const player = requirePlayer();
        if (!rateLimiter.allow(`chat:${player.id}`, 6, 5_000)) {
          throw new Error("Chat rate limit reached.");
        }
        const parsed = chatSchema.parse(raw);
        const msg = roomManager.sendChatMessage({
          roomId: parsed.roomId,
          playerId: player.id,
          message: parsed.message,
          reactionId: parsed.reactionId,
        });
        if (ack) ack({ ok: true, data: msg });
      } catch (err) {
        emitErr(err, ack);
      }
    });

    socket.on("disconnect", () => {
      roomManager.handleDisconnect(socket.id);
      if (sessionPlayer) rateLimiter.clear(`chat:${sessionPlayer.id}`);
    });
  });
}
