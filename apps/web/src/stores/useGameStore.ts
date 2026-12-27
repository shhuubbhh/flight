import { create } from "zustand";
import type {
  CameraMode,
  GraphicsPreset,
  GuestSession,
  RoomStateSnapshot,
  RoomSummary,
  ServerConfigInfo,
} from "@flight404/game-types";

export type AppRoute =
  | "landing"
  | "play"
  | "practice"
  | "verify"
  | "howto"
  | "settings";

export interface AudioSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  reducedIntensity: boolean;
}

export interface AccessibilitySettings {
  reducedMotion: boolean;
  reducedFlashing?: boolean;
  disableCameraShake: boolean;
  reducedCrashIntensity: boolean;
  captionsEnabled: boolean;
}

export interface ToastNotice {
  id: string;
  message: string;
  tone: "info" | "success" | "warning" | "error";
}

interface GameStoreState {
  route: AppRoute;
  verifyFlightId: string | null;
  session: GuestSession | null;
  serverConfig: ServerConfigInfo | null;
  connected: boolean;
  clockOffsetMs: number;
  publicRooms: RoomSummary[];
  room: RoomStateSnapshot | null;
  cameraMode: CameraMode;
  graphicsPreset: GraphicsPreset;
  seatMapViewMode: "3d" | "2d";
  selectedSeat: string | null;
  chatOpen: boolean;
  boardingPassOpen: boolean;
  skipCinematic: boolean;
  captionText: string | null;
  audio: AudioSettings;
  accessibility: AccessibilitySettings;
  toasts: ToastNotice[];
  webglSupported: boolean;

  setRoute: (route: AppRoute, verifyFlightId?: string | null) => void;
  setSession: (session: GuestSession | null) => void;
  setServerConfig: (cfg: ServerConfigInfo) => void;
  setConnected: (connected: boolean) => void;
  setClockOffsetMs: (offset: number) => void;
  setPublicRooms: (rooms: RoomSummary[]) => void;
  setRoom: (room: RoomStateSnapshot | null) => void;
  setCameraMode: (mode: CameraMode) => void;
  setGraphicsPreset: (preset: GraphicsPreset) => void;
  setSeatMapViewMode: (mode: "3d" | "2d") => void;
  setSelectedSeat: (seat: string | null) => void;
  setChatOpen: (open: boolean) => void;
  setBoardingPassOpen: (open: boolean) => void;
  setSkipCinematic: (skip: boolean) => void;
  setCaptionText: (text: string | null) => void;
  updateAudio: (patch: Partial<AudioSettings>) => void;
  updateAccessibility: (patch: Partial<AccessibilitySettings>) => void;
  pushToast: (message: string, tone?: ToastNotice["tone"]) => void;
  dismissToast: (id: string) => void;
  setWebglSupported: (ok: boolean) => void;
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

const initialSession = (() => {
  try {
    const raw = localStorage.getItem("f404_session");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GuestSession;
    return parsed.expiresAt > Date.now() ? parsed : null;
  } catch {
    return null;
  }
})();

export const useGameStore = create<GameStoreState>((set) => ({
  route: "landing",
  verifyFlightId: null,
  session: initialSession,
  serverConfig: null,
  connected: false,
  clockOffsetMs: 0,
  publicRooms: [],
  room: null,
  cameraMode: "auto",
  graphicsPreset: (localStorage.getItem("f404_gfx") as GraphicsPreset) || (window.innerWidth < 760 ? "LOW" : "MEDIUM"),
  seatMapViewMode: "3d",
  selectedSeat: null,
  chatOpen: false,
  boardingPassOpen: false,
  skipCinematic: false,
  captionText: null,
  audio: loadJson<AudioSettings>("f404_audio", {
    masterVolume: 0.75,
    musicVolume: 0.5,
    sfxVolume: 0.85,
    muted: false,
    reducedIntensity: false,
  }),
  accessibility: loadJson<AccessibilitySettings>("f404_a11y", {
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    reducedFlashing: false,
    disableCameraShake: false,
    reducedCrashIntensity: false,
    captionsEnabled: true,
  }),
  toasts: [],
  webglSupported: true,

  setRoute: (route, verifyFlightId = null) => set({ route, verifyFlightId }),
  setSession: (session) => {
    try {
      if (session) localStorage.setItem("f404_session", JSON.stringify(session));
      else localStorage.removeItem("f404_session");
    } catch {
      // ignore storage errors
    }
    set({ session });
  },
  setServerConfig: (serverConfig) => set({ serverConfig }),
  setConnected: (connected) => set({ connected }),
  setClockOffsetMs: (clockOffsetMs) => set({ clockOffsetMs }),
  setPublicRooms: (publicRooms) => set({ publicRooms }),
  setRoom: (room) =>
    set((state) => {
      if (room?.roomId) {
        try {
          sessionStorage.setItem("f404_last_room", room.roomId);
        } catch {
          // ignore
        }
      }
      const prevPhase = state.room?.phase;
      const shouldResetSkip = prevPhase !== room?.phase ? false : state.skipCinematic;
      return {
        room,
        skipCinematic: shouldResetSkip,
        boardingPassOpen:
          room?.phase === "SEAT_ASSIGNMENT" && prevPhase !== "SEAT_ASSIGNMENT"
            ? true
            : state.boardingPassOpen,
        selectedSeat: room?.phase === "SEAT_EXCHANGE" ? state.selectedSeat : null,
      };
    }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  setGraphicsPreset: (graphicsPreset) => {
    try {
      localStorage.setItem("f404_gfx", graphicsPreset);
    } catch {
      // ignore
    }
    set({ graphicsPreset });
  },
  setSeatMapViewMode: (seatMapViewMode) => set({ seatMapViewMode }),
  setSelectedSeat: (selectedSeat) => set({ selectedSeat }),
  setChatOpen: (chatOpen) => set({ chatOpen }),
  setBoardingPassOpen: (boardingPassOpen) => set({ boardingPassOpen }),
  setSkipCinematic: (skipCinematic) => set({ skipCinematic }),
  setCaptionText: (captionText) => set({ captionText }),
  updateAudio: (patch) =>
    set((state) => {
      const next = { ...state.audio, ...patch };
      try {
        localStorage.setItem("f404_audio", JSON.stringify(next));
      } catch {
        // ignore
      }
      return { audio: next };
    }),
  updateAccessibility: (patch) =>
    set((state) => {
      const next = { ...state.accessibility, ...patch };
      try {
        localStorage.setItem("f404_a11y", JSON.stringify(next));
      } catch {
        // ignore
      }
      return { accessibility: next };
    }),
  pushToast: (message, tone = "info") => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((state) => ({ toasts: [...state.toasts.slice(-3), { id, message, tone }] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 4200);
  },
  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
  setWebglSupported: (webglSupported) => set({ webglSupported }),
}));
