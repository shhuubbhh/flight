import cors from "cors";
import express from "express";
import helmet from "helmet";
import http from "node:http";
import { Server } from "socket.io";
import {
  ALGORITHM_VERSION,
  MAX_SURVIVORS,
  MIN_PASSENGERS,
  MIN_SURVIVORS,
  SUPPORTED_CAPACITIES,
  type LeaderboardMetric,
  type LeaderboardPeriod,
  type ServerConfigInfo,
} from "@flight404/game-types";
import { config } from "./config.js";
import { DataStore } from "./database/store.js";
import { RoomManager } from "./game-engine/roomManager.js";
import { LockManager } from "./rooms/locks.js";
import { registerSocketHandlers } from "./sockets/handlers.js";

export function createFlight404Server() {
  const app = express();
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: config.clientOrigin === "*" ? true : [config.clientOrigin, "http://127.0.0.1:5173"],
      credentials: true,
    })
  );
  app.use(express.json({ limit: "256kb" }));

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: config.clientOrigin === "*" ? true : [config.clientOrigin, "http://127.0.0.1:5173"],
      credentials: true,
    },
    transports: ["websocket", "polling"],
  });

  const store = new DataStore();
  const locks = new LockManager();
  const roomManager = new RoomManager(store, locks, {
    evictSocket: (roomId, socketId) => {
      const socket = io.sockets.sockets.get(socketId);
      if (!socket) return;
      socket.leave(roomId);
      if (socket.data.activeRoomId === roomId) socket.data.activeRoomId = null;
      socket.emit("room:player-kicked", { roomId });
    },
    emitRoomEvent: (roomId, event, payload) => {
      io.to(roomId).emit(event, payload);
    },
    emitRoomState: (roomId, snapshot) => {
      io.to(roomId).emit("room:state", snapshot);
    },
    emitRoomList: (rooms) => {
      io.emit("room:list", rooms);
    },
  });

  registerSocketHandlers(io, roomManager);

  app.get("/api/health", async (_req, res) => {
    const relayer = await roomManager.entropy.getRelayerHealth();
    res.json({
      status: "ok",
      randomnessMode: config.randomnessMode,
      persistenceMode: store.mode,
      redisMode: locks.mode,
      relayer,
      serverTime: Date.now(),
    });
  });

  app.get("/api/config", (_req, res) => {
    const info: ServerConfigInfo = {
      randomnessMode: config.randomnessMode,
      allowDevBots: config.allowDevBots,
      blockchainNetwork: config.chainName,
      chainId: config.chainId,
      contractAddress: config.flight404ContractAddress || null,
      pythEntropyAddress: config.pythEntropyAddress,
      pythEntropyProvider: config.pythEntropyProvider,
      explorerUrl: config.explorerUrl,
      algorithmVersion: ALGORITHM_VERSION,
      supportedCapacities: SUPPORTED_CAPACITIES,
      minPassengers: MIN_PASSENGERS,
      minSurvivors: MIN_SURVIVORS,
      maxSurvivors: MAX_SURVIVORS,
      persistenceMode: store.mode,
      redisMode: locks.mode,
    };
    res.json(info);
  });

  app.get("/api/rooms", (_req, res) => {
    res.json({ rooms: roomManager.listPublicRooms() });
  });

  app.get("/api/rooms/:roomId", (req, res) => {
    const snap = roomManager.getRoomSnapshot(req.params.roomId);
    if (!snap) return res.status(404).json({ error: "Room not found" });
    return res.json(snap);
  });

  app.get("/api/flights/history", (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 30)));
    res.json({ flights: store.getFlightHistory(limit) });
  });

  app.get("/api/flights/:flightId/verify", async (req, res, next) => {
    let bundle = roomManager.getVerificationBundleByFlightId(req.params.flightId);
    try {
      bundle ??= await store.getArchivedBundle(req.params.flightId);
    } catch (error) {
      return next(error);
    }
    if (!bundle) return res.status(404).json({ error: "Flight verification data not found" });
    return res.json(bundle);
  });

  app.get("/api/leaderboard", (req, res) => {
    const validMetrics: LeaderboardMetric[] = [
      "survivals",
      "survivalRate",
      "longestStreak",
      "totalFlights",
      "savedByExchange",
    ];
    const validPeriods: LeaderboardPeriod[] = ["daily", "weekly", "all"];
    const metric = validMetrics.includes(req.query.metric as LeaderboardMetric)
      ? (req.query.metric as LeaderboardMetric)
      : "survivals";
    const period = validPeriods.includes(req.query.period as LeaderboardPeriod)
      ? (req.query.period as LeaderboardPeriod)
      : "all";
    res.json({ metric, period, entries: store.getLeaderboard(metric, period) });
  });

  app.get("/api/players/:playerId/stats", (req, res) => {
    const stats = store.getPlayerStats(req.params.playerId);
    res.json({ stats: stats ?? null });
  });

  // Dev-only fault injection endpoint for testing delayed/failed/duplicate Entropy callbacks
  if (config.randomnessMode === "MOCK" && config.nodeEnv !== "production") {
    app.post("/api/dev/mock-faults", (req, res) => {
      const { delayMs, forceFail, injectDuplicateCallback } = req.body ?? {};
      roomManager.entropy.mockFaults = {
        delayMs: typeof delayMs === "number" ? delayMs : undefined,
        forceFail: typeof forceFail === "boolean" ? forceFail : undefined,
        injectDuplicateCallback:
          typeof injectDuplicateCallback === "boolean" ? injectDuplicateCallback : undefined,
      };
      res.json({ ok: true, mockFaults: roomManager.entropy.mockFaults });
    });
  }

  return { app, server, io, store, locks, roomManager };
}

const isMain = process.argv[1]?.endsWith("index.js") || process.argv[1]?.endsWith("index.ts");
if (isMain) {
  const { server } = createFlight404Server();
  server.listen(config.port, "0.0.0.0", () => {
    console.log(
      `[Flight404 Server] Listening on http://0.0.0.0:${config.port} | Mode: ${config.randomnessMode} | Bots: ${config.allowDevBots}`
    );
  });
}
