import { REMOVAL_MESSAGE } from "@flight404/game-types";
import { soundEngine } from "../audio/SoundEngine";
import { io, type Socket } from "socket.io-client";
import type {
  AircraftCapacity,
  GuestSession,
  RoomStateSnapshot,
  RoomSummary,
  SeatExchangeRequest,
} from "@flight404/game-types";
import { useGameStore } from "../stores/useGameStore";

const WS_URL =
  import.meta.env.VITE_WS_URL ||
  (typeof window !== "undefined" ? window.location.origin : "http://localhost:3001");

export const API_URL =
  import.meta.env.VITE_API_URL ||
  (typeof window !== "undefined" ? window.location.origin : "http://localhost:3001");

type AckResult<T = unknown> = { ok: boolean; data?: T; error?: string };

class SocketClient {
  private socket: Socket | null = null;

  connect(): Socket {
    if (this.socket) return this.socket;
    const store = useGameStore.getState();

    const socket = io(WS_URL, {
      transports: ["websocket", "polling"],
      auth: { token: store.session?.token },
      reconnection: true,
      reconnectionDelay: 600,
      reconnectionAttempts: Infinity,
    });

    socket.on("connect", () => {
      const s = useGameStore.getState();
      s.setConnected(true);
      this.syncClock();

      // Re-authenticate & attempt room reconnection if user refreshed mid-flight
      if (s.session?.token) {
        socket.emit("auth:guest", {
          displayName: s.session.player.displayName,
          avatarId: s.session.player.avatarId,
          token: s.session.token,
        });
        const lastRoom = sessionStorage.getItem("f404_last_room");
        if (lastRoom && s.room?.roomId === lastRoom) {
          socket.emit("room:reconnect", { roomId: lastRoom });
        }
      }
    });

    socket.on("disconnect", () => {
      useGameStore.getState().setConnected(false);
    });

    socket.on("time:synced", (payload: { clientSentAt: number; serverTime: number }) => {
      const rtt = Date.now() - payload.clientSentAt;
      const estimatedServerNow = payload.serverTime + rtt / 2;
      useGameStore.getState().setClockOffsetMs(estimatedServerNow - Date.now());
    });

    socket.on("auth:session", (session: GuestSession) => {
      useGameStore.getState().setSession(session);
    });

    socket.on("room:player-kicked", ({ roomId }: { roomId: string }) => {
      const state = useGameStore.getState();
      if (state.room?.roomId !== roomId) return;
      sessionStorage.removeItem("f404_last_room");
      state.setRoom(null);
      state.setChatOpen(false);
      state.setBoardingPassOpen(false);
      state.setRoute("landing");
      state.pushToast(REMOVAL_MESSAGE, "warning");
    });

    socket.on("room:list", (rooms: RoomSummary[]) => {
      useGameStore.getState().setPublicRooms(rooms);
    });

    socket.on("room:state", (snap: RoomStateSnapshot) => {
      useGameStore.getState().setRoom(snap);
    });

    socket.on("seat:exchange:incoming", (req: SeatExchangeRequest) => {
      const s = useGameStore.getState();
      if (s.room?.flightId !== req.flightId) return;
      if (s.session?.player.id === req.receiverId) {
        soundEngine.playSwapRequest();
        s.setBoardingPassOpen(false);
        s.setChatOpen(false);
        s.setSelectedSeat(null);
        if (s.route !== "play")
          s.pushToast(req.requesterName + " requested a seat swap. Open Play to respond.", "info");
      }
    });

    socket.on("seat:exchange:updated", (req: SeatExchangeRequest) => {
      const s = useGameStore.getState();
      const id = s.session?.player.id;
      if (s.room?.flightId !== req.flightId || (id !== req.requesterId && id !== req.receiverId)) return;
      const action =
        req.status === "REJECTED" ? "rejected" : req.status === "CANCELLED" ? "cancelled" : "expired";
      s.pushToast(`Seat swap ${action}. ${req.requesterSeat} ↔ ${req.receiverSeat}`, "info");
    });

    socket.on("seat:exchange:completed", (req: SeatExchangeRequest) => {
      const s = useGameStore.getState();
      const myId = s.session?.player.id;
      if (myId === req.requesterId || myId === req.receiverId) {
        soundEngine.playSwapConfirm();
        s.pushToast(`Seat swap confirmed! ${req.requesterSeat} ↔ ${req.receiverSeat}`, "success");
      }
    });

    socket.on("flight:mayday", () => {
      // The active flight has its own timed announcement, HUD and captions.
      const s = useGameStore.getState();
      if (s.route !== "play") s.pushToast("MAYDAY! MAYDAY! Brace for emergency descent!", "error");
    });

    socket.on("error:event", (payload: { message?: string }) => {
      useGameStore.getState().pushToast(payload?.message || "Server error", "error");
    });

    this.socket = socket;
    return socket;
  }

  private emitAck<T>(event: string, payload: unknown): Promise<T> {
    const socket = this.connect();
    return new Promise((resolve, reject) => {
      socket.timeout(10_000).emit(event, payload, (err: Error | null, res?: AckResult<T>) => {
        if (err) return reject(new Error("Request timed out. Check connection."));
        if (!res?.ok) return reject(new Error(res?.error || "Request failed"));
        resolve(res.data as T);
      });
    });
  }

  syncClock(): void {
    this.socket?.emit("time:sync", Date.now());
  }

  async ensureGuest(displayName: string, avatarId: string): Promise<GuestSession> {
    const existing = useGameStore.getState().session;
    const session = await this.emitAck<GuestSession>("auth:guest", {
      displayName,
      avatarId,
      token: existing?.token,
    });
    useGameStore.getState().setSession(session);
    return session;
  }

  async createRoom(opts: {
    roomName?: string;
    isPrivate: boolean;
    capacity: AircraftCapacity;
    survivorCount: number;
  }): Promise<RoomStateSnapshot> {
    const snap = await this.emitAck<RoomStateSnapshot>("room:create", opts);
    useGameStore.getState().setRoom(snap);
    return snap;
  }

  async joinRoom(roomIdOrCode: string): Promise<RoomStateSnapshot> {
    const snap = await this.emitAck<RoomStateSnapshot>("room:join", { roomIdOrCode });
    useGameStore.getState().setRoom(snap);
    return snap;
  }

  async spectateRoom(roomId: string): Promise<RoomStateSnapshot> {
    const snap = await this.emitAck<RoomStateSnapshot>("spectator:join", { roomId });
    useGameStore.getState().setRoom(snap);
    return snap;
  }

  async leaveRoom(roomId: string): Promise<void> {
    await this.emitAck("room:leave", { roomId }).catch(() => undefined);
    sessionStorage.removeItem("f404_last_room");
    useGameStore.getState().setRoom(null);
  }

  async configureRoom(opts: {
    roomId: string;
    capacity?: AircraftCapacity;
    survivorCount?: number;
    roomName?: string;
  }): Promise<RoomStateSnapshot> {
    return this.emitAck<RoomStateSnapshot>("room:configure", opts);
  }

  async addBots(roomId: string, count: number): Promise<RoomStateSnapshot> {
    return this.emitAck<RoomStateSnapshot>("room:addBots", { roomId, count });
  }

  async closeBoarding(roomId: string): Promise<void> {
    await this.emitAck("room:startBoardingClose", { roomId });
  }

  async kickPlayer(roomId: string, playerId: string): Promise<void> {
    return this.emitAck("room:kick-player", { roomId, playerId });
  }

  async cancelExchange(roomId: string, exchangeId: string): Promise<SeatExchangeRequest> {
    return this.emitAck("seat:exchange:cancel", { roomId, exchangeId });
  }

  async requestExchange(
    roomId: string,
    targetSeat: string,
    receiverId: string,
  ): Promise<SeatExchangeRequest> {
    return this.emitAck<SeatExchangeRequest>("seat:exchange:request", { roomId, targetSeat, receiverId });
  }

  async acceptExchange(roomId: string, exchangeId: string): Promise<SeatExchangeRequest> {
    return this.emitAck<SeatExchangeRequest>("seat:exchange:accept", { roomId, exchangeId });
  }

  async rejectExchange(roomId: string, exchangeId: string): Promise<SeatExchangeRequest> {
    return this.emitAck<SeatExchangeRequest>("seat:exchange:reject", { roomId, exchangeId });
  }

  async sendChat(roomId: string, message?: string, reactionId?: string): Promise<void> {
    await this.emitAck("chat:message", { roomId, message, reactionId });
  }
}

export const socketClient = new SocketClient();
