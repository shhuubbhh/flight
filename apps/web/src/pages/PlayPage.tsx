import { usePractice } from "../game/practice";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Bot,
  Camera,
  Check,
  Eye,
  LogOut,
  MessageSquare,
  Plane,
  Play,
  Plus,
  Ticket,
  Users,
  Volume2,
  VolumeX,
  X,
  Map,
  Box,
  FastForward,
} from "lucide-react";
import {
  MIN_PASSENGERS,
  SUPPORTED_CAPACITIES,
  type AircraftCapacity,
  type CameraMode,
} from "@flight404/game-types";
import { AVATAR_CATALOG, formatElapsedSeconds, getAvatar } from "@flight404/shared";
import { BoardingPassModal } from "../components/BoardingPassModal";
import { ChatDrawer } from "../components/ChatDrawer";
import { ResultRevealOverlay } from "../components/ResultRevealOverlay";
import { SeatMap2D } from "../components/SeatMap2D";
import { callout } from "../scenes/timeline";
import { FlightScene3D } from "../scenes/FlightScene3D";
import { socketClient } from "../multiplayer/socketClient";
import { soundEngine } from "../audio/SoundEngine";
import { useGameStore } from "../stores/useGameStore";

export const CAMERA_MODES: Array<{ id: CameraMode; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "wide", label: "Wide" },
  { id: "front", label: "Nose" },
  { id: "side", label: "Profile" },
  { id: "low", label: "Low" },
  { id: "engine", label: "Fan" },
  { id: "distant", label: "Distant" },
  { id: "chase", label: "Chase" },
  { id: "window", label: "Window" },
  { id: "firstPerson", label: "Seat FPV" },
  { id: "cabin", label: "Cabin" },
  { id: "cockpit", label: "Cockpit" },
  { id: "wing", label: "Wing" },
];

function useNowTick(ms = 250) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export function PlayPage({ practice = false }: { practice?: boolean }) {
  const simulation = usePractice(practice);
  const setRoute = useGameStore((s) => s.setRoute);
  const session = useGameStore((s) => s.session);
  const serverConfig = useGameStore((s) => s.serverConfig);
  const publicRooms = useGameStore((s) => s.publicRooms);
  const multiplayer = useGameStore((s) => s.room);
  const room = simulation.room ?? multiplayer;
  const playerId = practice ? "0" : session?.player.id;
  const leave = () => (practice ? setRoute("landing") : room && void socketClient.leaveRoom(room.roomId));
  const clockOffsetMs = useGameStore((s) => s.clockOffsetMs);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const setCameraMode = useGameStore((s) => s.setCameraMode);
  const graphicsPreset = useGameStore((s) => s.graphicsPreset);
  const seatMapViewMode = useGameStore((s) => s.seatMapViewMode);
  const setSeatMapViewMode = useGameStore((s) => s.setSeatMapViewMode);
  const selectedSeat = useGameStore((s) => s.selectedSeat);
  const setSelectedSeat = useGameStore((s) => s.setSelectedSeat);
  const chatOpen = useGameStore((s) => s.chatOpen);
  const setChatOpen = useGameStore((s) => s.setChatOpen);
  const boardingPassOpen = useGameStore((s) => s.boardingPassOpen);
  const setBoardingPassOpen = useGameStore((s) => s.setBoardingPassOpen);
  const skipCinematic = useGameStore((s) => s.skipCinematic);
  const setSkipCinematic = useGameStore((s) => s.setSkipCinematic);
  const captionText = useGameStore((s) => s.captionText);
  const audio = useGameStore((s) => s.audio);
  const updateAudio = useGameStore((s) => s.updateAudio);
  const accessibility = useGameStore((s) => s.accessibility);
  const pushToast = useGameStore((s) => s.pushToast);
  const webglSupported = useGameStore((s) => s.webglSupported);
  const setWebglSupported = useGameStore((s) => s.setWebglSupported);

  const [displayName, setDisplayName] = useState(session?.player.displayName ?? "");
  const [avatarId, setAvatarId] = useState(session?.player.avatarId ?? "pilot");
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [createName, setCreateName] = useState("");
  const [createPrivate, setCreatePrivate] = useState(false);
  const [createCapacity, setCreateCapacity] = useState<AircraftCapacity>(36);
  const [createSurvivors, setCreateSurvivors] = useState(3);
  const [busy, setBusy] = useState(false);

  const selectSeat = useCallback(
    (label: string) => {
      if (
        playerId &&
        room?.phase === "SEAT_EXCHANGE" &&
        room.passengers.some((p) => p.currentSeat === label && p.id !== playerId)
      ) {
        setSelectedSeat(label);
      }
    },
    [room, playerId, setSelectedSeat],
  );
  const renderingFailed = useCallback(() => setWebglSupported(false), [setWebglSupported]);
  useEffect(() => () => soundEngine.syncWithPhase(null), []);
  const now = useNowTick(250) + (practice ? 0 : clockOffsetMs);
  useEffect(() => {
    setSelectedSeat(null);
    setSkipCinematic(false);
    setBoardingPassOpen(false);
    setChatOpen(false);
  }, [practice]);
  useEffect(() => {
    if (!practice) return;
    setSkipCinematic(false);
    setSelectedSeat(null);
    setBoardingPassOpen(false);
  }, [practice, room?.phase]);

  // A pass opened automatically during assignment must not obscure timed shots.
  useEffect(() => {
    if (
      room?.phase === "SEATS_LOCKED" ||
      room?.phase === "TAKEOFF" ||
      room?.phase === "MAYDAY" ||
      room?.phase === "RESULTS"
    ) {
      setBoardingPassOpen(false);
    }
  }, [room?.phase, setBoardingPassOpen]);

  const myPlayer = room?.passengers.find((p) => p.id === playerId);
  const isHost = Boolean(room && room.hostId === playerId);
  const incomingRequests = room?.pendingExchanges.filter((ex) => ex.receiverId === playerId) ?? [];

  useEffect(() => {
    soundEngine.syncWithPhase(
      room?.phase ?? null,
      myPlayer?.survived ?? null,
      (room?.phaseStartedAt ?? Date.now()) - (practice ? 0 : clockOffsetMs),
      room?.cosmetics.crashEnvironment,
    );
  }, [
    room?.phase,
    room?.phaseStartedAt,
    room?.cosmetics.crashEnvironment,
    practice,
    clockOffsetMs,
    myPlayer?.survived,
  ]);

  const ensureAuth = async () => {
    soundEngine.unlock();
    const name = displayName.trim() || "Passenger";
    await socketClient.ensureGuest(name, avatarId);
  };

  const handleCreateRoom = async () => {
    setBusy(true);
    try {
      await ensureAuth();
      await socketClient.createRoom({
        roomName: createName.trim() || undefined,
        isPrivate: createPrivate,
        capacity: createCapacity,
        survivorCount: createSurvivors,
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to create room", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (roomIdOrCode: string) => {
    setBusy(true);
    try {
      await ensureAuth();
      await socketClient.joinRoom(roomIdOrCode);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to join room", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSpectate = async (roomId: string) => {
    setBusy(true);
    try {
      await ensureAuth();
      await socketClient.spectateRoom(roomId);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to spectate", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleAddBots = async (count: number) => {
    if (!room) return;
    try {
      await socketClient.addBots(room.roomId, count);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Could not add test passengers", "error");
    }
  };

  const handleStartBoardingClose = async () => {
    if (!room) return;
    try {
      if (practice) return simulation.next();
      await socketClient.closeBoarding(room.roomId);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Cannot depart yet", "error");
    }
  };

  const handleRequestSwap = async (seatLabel: string) => {
    if (!room) return;
    try {
      if (practice) {
        simulation.swap(seatLabel);
        setSelectedSeat(null);
        soundEngine.playSwapConfirm();
        return;
      }
      await socketClient.requestExchange(room.roomId, seatLabel);
      pushToast(`Exchange request sent for seat ${seatLabel}!`, "info");
      setSelectedSeat(null);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Swap failed", "error");
    }
  };

  const handleRespondSwap = async (exchangeId: string, accept: boolean) => {
    if (!room) return;
    try {
      if (accept) {
        await socketClient.acceptExchange(room.roomId, exchangeId);
        soundEngine.playSwapConfirm();
      } else {
        await socketClient.rejectExchange(room.roomId, exchangeId);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Action failed", "error");
    }
  };

  const handleRejectSwap = async (exchangeId: string) => {
    if (!room) return;
    try {
      await socketClient.rejectExchange(room.roomId, exchangeId);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Action failed", "error");
    }
  };

  // ============================================================
  // View 1: Airport Terminal Lobby Browser (not yet inside a room)
  // ============================================================
  if (!room) {
    return (
      <div className="relative min-h-screen pt-24 pb-24 px-4 max-w-6xl mx-auto">
        <div className="mb-6">
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-wider text-white">
            DEPARTURE <span className="text-lavender">TERMINAL</span>
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Enter your passenger name, choose an avatar, and board a public or private flight. No wallet
            required.
          </p>
        </div>

        <div className="grid lg:grid-cols-[360px_1fr] gap-6">
          {/* Passenger Check-in Card */}
          <div className="hud-panel rounded-2xl p-5 space-y-5 h-fit">
            <div>
              <label className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block mb-1.5">
                Passenger Name
              </label>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Maverick"
                maxLength={20}
                className="w-full px-3.5 py-2.5 rounded-xl bg-midnight border border-white/15 text-sm text-white focus:outline-none focus:border-lavender"
              />
            </div>

            <div>
              <label className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block mb-2">
                Select Avatar
              </label>
              <div className="grid grid-cols-5 gap-2">
                {AVATAR_CATALOG.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setAvatarId(av.id)}
                    title={av.label}
                    className={`h-11 rounded-xl flex items-center justify-center text-lg border transition ${
                      avatarId === av.id
                        ? "border-lavender scale-105 shadow-[0_0_12px_rgba(196,181,253,0.23)]"
                        : "border-white/10 opacity-75 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: `${av.color}33` }}
                  >
                    {av.emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-white/10 space-y-2.5">
              <label className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block">
                Join by Room Code
              </label>
              <div className="flex gap-2">
                <input
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                  placeholder="ABC123"
                  maxLength={10}
                  className="flex-1 px-3 py-2 rounded-xl bg-midnight border border-white/15 font-mono text-sm uppercase text-white focus:outline-none focus:border-lavender"
                />
                <button
                  type="button"
                  disabled={busy || !roomCodeInput.trim()}
                  onClick={() => void handleJoin(roomCodeInput.trim())}
                  className="px-4 py-2 rounded-xl bg-lavender/20 border border-lavender/40 text-lavender font-semibold text-xs hover:bg-lavender/30 disabled:opacity-40"
                >
                  Join
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Create Flight + Active Public Flights */}
          <div className="space-y-6">
            <button
              className="hud-panel rounded-xl p-4 w-full text-left flex gap-3 items-center"
              onClick={() => {
                soundEngine.unlock();
                setRoute("practice");
              }}
            >
              <Bot className="text-violet-400" /> Solo practice{" "}
              <span className="text-xs text-slate-300">11 simulated passengers</span>
            </button>
            {/* Create Flight Panel */}
            <div className="hud-panel rounded-2xl p-5">
              <h2 className="font-display font-bold text-lg text-white mb-4 flex items-center gap-2">
                <Plus className="w-4 h-4 text-lavender" /> Create a Flight
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder="Room name (optional)"
                  maxLength={40}
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-midnight border border-white/15 text-xs text-white focus:outline-none focus:border-lavender"
                />
                <select
                  value={createCapacity}
                  onChange={(e) => setCreateCapacity(Number(e.target.value) as AircraftCapacity)}
                  className="px-3 py-2 rounded-xl bg-midnight border border-white/15 text-xs text-white"
                >
                  {SUPPORTED_CAPACITIES.map((c) => (
                    <option key={c} value={c}>
                      {c} Passengers
                    </option>
                  ))}
                </select>
                <select
                  value={createSurvivors}
                  onChange={(e) => setCreateSurvivors(Number(e.target.value))}
                  className="px-3 py-2 rounded-xl bg-midnight border border-white/15 text-xs text-white"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} Survivor{n > 1 ? "s" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createPrivate}
                    onChange={(e) => setCreatePrivate(e.target.checked)}
                    className="accent-lavender"
                  />
                  Private Flight (invite link / room code only)
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCreateRoom()}
                  className="px-5 py-2.5 rounded-xl hud-btn-primary text-xs font-display uppercase tracking-wider"
                >
                  {busy ? "Creating..." : "Create Flight"}
                </button>
              </div>
            </div>

            {/* Public Flights List */}
            <div className="hud-panel rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display font-bold text-lg text-white">Active Flights</h2>
                <span className="text-xs font-mono text-slate-400">{publicRooms.length} live</span>
              </div>
              {publicRooms.length === 0 ? (
                <div className="text-center py-10 text-sm text-slate-400">
                  No active public flights right now. Create one above to open boarding!
                </div>
              ) : (
                <div className="space-y-2.5">
                  {publicRooms.map((r) => (
                    <div
                      key={r.roomId}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display font-bold text-lavender">{r.flightNumber}</span>
                          <span className="text-sm font-semibold text-white">{r.roomName}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-white/10 text-slate-200">
                            {r.phase}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-3 font-mono">
                          <span>
                            {r.passengerCount}/{r.capacity} pax
                          </span>
                          <span>{r.survivorCount} survivors</span>
                          <span>Host: {r.hostName}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {r.phase === "LOBBY" ? (
                          <button
                            type="button"
                            onClick={() => void handleJoin(r.roomId)}
                            className="px-4 py-2 rounded-lg hud-btn-primary text-xs"
                          >
                            Board
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleSpectate(r.roomId)}
                            className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5"
                          >
                            <Eye className="w-3.5 h-3.5" /> Spectate
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // View 2: Inside an Active Flight Room
  // ============================================================
  const remainingExchangeSec =
    room.phase === "SEAT_EXCHANGE" && room.phaseDeadlineAt
      ? Math.max(0, Math.ceil((room.phaseDeadlineAt - now) / 1000))
      : null;

  const elapsedFlightSec =
    room.phase === "IN_FLIGHT" && room.flightStartedAt
      ? Math.max(0, (now - room.flightStartedAt) / 1000)
      : null;

  const sceneMode =
    room.phase === "LOBBY" || room.phase === "BOARDING_CLOSED" || room.phase === "SEAT_RANDOMNESS_PENDING"
      ? "airport"
      : room.phase === "SEAT_ASSIGNMENT" ||
          room.phase === "SEAT_EXCHANGE" ||
          room.phase === "SEATS_LOCKED" ||
          room.phase === "FLIGHT_RANDOMNESS_PENDING"
        ? "cabin"
        : room.phase === "TAKEOFF"
          ? "takeoff"
          : room.phase === "IN_FLIGHT"
            ? "inflight"
            : room.phase === "MAYDAY"
              ? "mayday"
              : room.phase === "CRASH" || room.phase === "WINNER_RANDOMNESS_PENDING"
                ? "crash"
                : "results";

  const selectedOccupant = selectedSeat
    ? room.passengers.find((p) => (p.currentSeat ?? p.finalSeat) === selectedSeat)
    : undefined;

  const topOffsetClass = serverConfig?.randomnessMode === "MOCK" ? "top-24" : "top-16";

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-midnight">
      {/* Live 3D Scene (or 2D Fallback) */}
      {webglSupported && !(room.phase === "SEAT_EXCHANGE" && seatMapViewMode === "2d") && !skipCinematic ? (
        <div className="absolute inset-0 isolate">
          <FlightScene3D
            mode={sceneMode}
            phase={room.phase}
            phaseStartedAt={room.phaseStartedAt - (practice ? 0 : clockOffsetMs)}
            lounge={room}
            capacity={room.capacity}
            passengers={room.passengers}
            myPlayerId={playerId}
            selectedSeat={selectedSeat}
            winningSeats={room.winningSeats}
            cameraMode={cameraMode}
            graphicsPreset={graphicsPreset}
            crashEnvironment={room.cosmetics.crashEnvironment}
            timeOfDay={room.cosmetics.timeOfDay}
            reducedFlashing={accessibility.reducedFlashing}
            disableShake={accessibility.disableCameraShake}
            reducedMotion={accessibility.reducedMotion}
            reducedCrashIntensity={accessibility.reducedCrashIntensity}
            onSelectSeat={selectSeat}
            onWebglError={renderingFailed}
          />
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center pt-20 pb-20 px-4 bg-gradient-to-b from-midnight to-deep">
          {sceneMode !== "cabin" && sceneMode !== "results" && (
            <div className="text-center">
              <Plane className="w-14 h-14 mx-auto text-violet-400 mb-4" />
              <p className="font-display text-xl">{room.flightStatusLabel}</p>
              {skipCinematic && <p className="text-sm text-slate-400">Cinematic skipped</p>}
            </div>
          )}
          {(room.phase === "SEAT_EXCHANGE" || room.phase === "RESULTS" || room.phase === "COMPLETED") && (
            <SeatMap2D
              capacity={room.capacity}
              passengers={room.passengers}
              myPlayerId={playerId}
              selectedSeat={selectedSeat}
              winningSeats={room.winningSeats}
              revealMode={room.phase === "RESULTS" || room.phase === "COMPLETED"}
              onSelectSeat={selectSeat}
            />
          )}
        </div>
      )}

      {/* Mayday Emergency Vignette */}
      {room.phase === "MAYDAY" &&
        !accessibility.reducedFlashing &&
        !accessibility.reducedMotion &&
        !accessibility.reducedCrashIntensity && (
          <div className="absolute inset-0 pointer-events-none emergency-vignette z-10" />
        )}

      {/* Minimal Top HUD Strip */}
      <div
        className={`fixed left-3 right-3 ${topOffsetClass} z-30 flex flex-wrap items-center justify-between gap-2 pointer-events-none`}
      >
        <div className="hud-panel rounded-xl px-3.5 py-2 flex flex-wrap items-center gap-2 pointer-events-auto text-xs">
          <div>
            <span className="font-display font-bold text-lavender text-sm mr-2">{room.flightNumber}</span>
            <span className="font-mono text-slate-300">{room.flightStatusLabel}</span>
          </div>
          <span className="w-px h-4 bg-white/15" />
          <span className="font-mono text-slate-200 flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-lavender" />
            {room.passengers.length}/{room.capacity}
          </span>
          <span className="font-mono text-[#22C55E]">{room.survivorCount} survive</span>
          {myPlayer?.currentSeat && (
            <>
              <span className="w-px h-4 bg-white/15" />
              <span className="font-mono font-bold text-white">Seat {myPlayer.currentSeat}</span>
            </>
          )}
          {elapsedFlightSec !== null && (
            <>
              <span className="w-px h-4 bg-white/15" />
              <span className="font-mono text-lavender">{formatElapsedSeconds(elapsedFlightSec)}</span>
            </>
          )}
          {remainingExchangeSec !== null && (
            <>
              <span className="w-px h-4 bg-white/15" />
              <span className="font-mono font-bold text-[#F59E0B]">{remainingExchangeSec}s left</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          {myPlayer?.currentSeat && (
            <button
              type="button"
              onClick={() => setBoardingPassOpen(true)}
              className="hud-panel rounded-lg px-2.5 py-2 text-xs flex items-center gap-1.5 hover:bg-white/10"
              title="View boarding pass"
            >
              <Ticket className="w-3.5 h-3.5 text-lavender" />
            </button>
          )}
          {room.phase === "SEAT_EXCHANGE" && (
            <button
              type="button"
              onClick={() => setSeatMapViewMode(seatMapViewMode === "3d" ? "2d" : "3d")}
              className="hud-panel rounded-lg px-2.5 py-2 text-xs flex items-center gap-1.5 hover:bg-white/10"
            >
              {seatMapViewMode === "3d" ? <Map className="w-3.5 h-3.5" /> : <Box className="w-3.5 h-3.5" />}
              <span className="inline">{seatMapViewMode === "3d" ? "2D Map" : "3D Cabin"}</span>
            </button>
          )}
          {(room.phase === "TAKEOFF" || room.phase === "CRASH") && (
            <button
              type="button"
              onClick={() => setSkipCinematic(!skipCinematic)}
              className="hud-panel rounded-lg px-2.5 py-2 text-xs flex items-center gap-1 hover:bg-white/10"
              title="Toggle cinematic animation"
            >
              <FastForward className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => updateAudio({ muted: !audio.muted })}
            className="hud-panel rounded-lg p-2 hover:bg-white/10"
            aria-label="Toggle mute"
          >
            {audio.muted ? (
              <VolumeX className="w-3.5 h-3.5 text-crimson" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-lavender" />
            )}
          </button>
          {!practice && (
            <button
              type="button"
              aria-label="Flight chat"
              onClick={() => setChatOpen(!chatOpen)}
              className="hud-panel rounded-lg px-2.5 py-2 text-xs flex items-center gap-1.5 hover:bg-white/10"
            >
              <MessageSquare className="w-3.5 h-3.5 text-lavender" />
            </button>
          )}
          <button
            type="button"
            onClick={leave}
            className="hud-panel rounded-lg p-2 hover:bg-crimson/20 text-slate-300 hover:text-crimson"
            aria-label="Leave flight"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Phase-specific Overlays */}
      {room.phase === "LOBBY" && (
        <div className="fixed inset-x-3 bottom-16 md:bottom-5 z-20 max-w-2xl mx-auto hud-panel rounded-2xl p-3 space-y-1 max-h-[39dvh] overflow-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-mono text-lavender uppercase">
                Gate {room.gate} ·{" "}
                {practice ? (
                  "Simulated passengers · Unverified"
                ) : (
                  <>
                    Room Code <strong className="text-white">{room.roomCode}</strong>
                    <button
                      type="button"
                      className="text-pearl ml-3 underline underline-offset-4"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(room.roomCode);
                          pushToast("Invite code copied", "success");
                        } catch {
                          pushToast("Share room code " + room.roomCode, "info");
                        }
                      }}
                    >
                      Copy invite code
                    </button>
                  </>
                )}
              </div>
              <h2 className="font-display font-bold text-xl text-white">{room.roomName}</h2>
            </div>
            <div className="text-right text-xs text-slate-300">
              {room.passengers.length} / {room.capacity} boarded
              <div className="text-[11px] text-slate-400">
                {practice ? "Bots accept your swaps" : <>Min {MIN_PASSENGERS} to depart</>}
              </div>
            </div>
          </div>

          {/* Passenger Chips */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {room.passengers.map((p) => {
              const av = getAvatar(p.avatarId);
              return (
                <span
                  key={p.id}
                  className="inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-xs"
                >
                  <span>{av.emoji}</span>
                  <span>{p.displayName}</span>
                  {p.isHost && <span className="text-[9px] font-mono text-[#F59E0B]">HOST</span>}
                </span>
              );
            })}
          </div>

          {isHost && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                {!practice && serverConfig?.allowDevBots && (
                  <button
                    type="button"
                    onClick={() => void handleAddBots(Math.max(1, MIN_PASSENGERS - room.passengers.length))}
                    className="px-3 py-2 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#F59E0B] text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Bot className="w-3.5 h-3.5" /> Add Test Passengers (Dev)
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={room.passengers.length < MIN_PASSENGERS}
                onClick={() => void handleStartBoardingClose()}
                className="px-5 py-2.5 rounded-xl hud-btn-primary text-xs font-display uppercase tracking-wider flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" /> Close Boarding & Depart
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pending Entropy States */}
      {(room.phase === "SEAT_RANDOMNESS_PENDING" ||
        room.phase === "FLIGHT_RANDOMNESS_PENDING" ||
        room.phase === "WINNER_RANDOMNESS_PENDING") && (
        <div className="fixed inset-x-0 bottom-20 z-20 flex justify-center px-4 pointer-events-none">
          <div className="hud-panel rounded-2xl px-6 py-4 text-center space-y-1.5 border border-lavender/40">
            <div className="font-display font-bold text-lg text-lavender animate-pulse">
              {room.phase === "WINNER_RANDOMNESS_PENDING"
                ? "Locating survivors..."
                : "Requesting Verifiable Randomness..."}
            </div>
            <div className="text-xs text-slate-300 font-mono">
              {room.randomnessMode === "MOCK"
                ? "Simulated Pyth Entropy callback (DEV MOCK MODE)"
                : "Awaiting Pyth Entropy V2 on-chain callback"}
            </div>
          </div>
        </div>
      )}

      {/* Seat Exchange Drawer */}
      {room.phase === "SEAT_EXCHANGE" && (
        <>
          {!selectedSeat && !incomingRequests.length && (
            <div className="fixed bottom-16 md:bottom-6 inset-x-0 flex justify-center pointer-events-none">
              <div className="hud-panel rounded-xl px-4 py-2 text-xs flex items-center gap-4">
                {myPlayer ? "Select another passenger to trade seats" : "Spectating seat exchange"}
                {practice && (
                  <button
                    className="hud-btn-primary pointer-events-auto rounded-lg px-3 py-2"
                    onClick={simulation.next}
                  >
                    Lock seats
                  </button>
                )}
              </div>
            </div>
          )}
          {/* Incoming Exchange Requests */}
          {incomingRequests.length > 0 && (
            <div className="fixed left-3 bottom-20 md:bottom-6 z-30 w-[calc(100vw-24px)] max-w-sm space-y-2">
              {incomingRequests.map((req) => (
                <div
                  key={req.id}
                  className="hud-panel rounded-xl p-3.5 border border-[#F59E0B]/50 shadow-xl space-y-2.5"
                >
                  <div className="flex items-center gap-2 text-xs text-amber-300 font-bold">
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Seat Exchange Request
                  </div>
                  <p className="text-xs text-slate-200">
                    <strong>{req.requesterName}</strong> ({req.requesterSeat}) wants to swap for your seat{" "}
                    <strong>{req.receiverSeat}</strong>.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRespondSwap(req.id, true)}
                      className="flex-1 py-1.5 rounded-lg bg-[#22C55E] text-[#041409] font-bold text-xs flex items-center justify-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRejectSwap(req.id)}
                      className="flex-1 py-1.5 rounded-lg bg-white/10 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" /> Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Selected Seat Action Card */}
          {!incomingRequests.length &&
            myPlayer &&
            selectedSeat &&
            selectedOccupant &&
            selectedOccupant.id !== playerId && (
              <div className="fixed inset-x-0 bottom-20 md:bottom-6 z-30 flex justify-center px-4 pointer-events-none">
                <div className="hud-panel rounded-2xl px-5 py-3.5 flex items-center gap-4 pointer-events-auto border border-lavender/50">
                  <div>
                    <div className="text-xs text-slate-400">Seat {selectedSeat}</div>
                    <div className="font-bold text-sm text-white">{selectedOccupant.displayName}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRequestSwap(selectedSeat)}
                    className="px-4 py-2 rounded-xl hud-btn-primary text-xs flex items-center gap-1.5"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" /> {practice ? "Swap seats" : "Request Exchange"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSeat(null)}
                    className="p-1.5 text-slate-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
        </>
      )}

      {/* In-Flight Camera Selector Bar */}
      {room.phase === "IN_FLIGHT" && webglSupported && (
        <div className="fixed inset-x-0 bottom-16 md:bottom-5 z-20 flex justify-center px-3 pointer-events-none">
          <div className="hud-panel rounded-full px-2 py-1.5 flex items-center gap-1 overflow-x-auto max-w-full pointer-events-auto">
            <Camera className="w-3.5 h-3.5 text-lavender mx-1.5 shrink-0" />
            {CAMERA_MODES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCameraMode(c.id)}
                className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium transition ${
                  cameraMode === c.id
                    ? "bg-lavender text-midnight font-bold"
                    : "text-slate-300 hover:bg-white/10"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {room.phase === "MAYDAY" && now - room.phaseStartedAt >= callout * 1000 && (
        <div
          role="alert"
          className="fixed inset-x-0 bottom-[14%] z-20 flex justify-center pointer-events-none"
        >
          <div className="hud-panel border-crimson/60 rounded-xl px-6 py-2 text-center">
            <div className="font-display text-crimson font-bold tracking-[.35em] text-xl">MAYDAY</div>
            <div className="text-[10px] font-mono uppercase tracking-[.18em] text-pearl">
              Emergency descent
            </div>
          </div>
        </div>
      )}

      {/* Results & Completed Overlay */}
      {(room.phase === "RESULTS" || room.phase === "COMPLETED") && (
        <div className="fixed inset-x-0 top-20 bottom-14 md:bottom-0 z-30 flex items-start justify-center p-4 overflow-y-auto bg-midnight/65 backdrop-blur-[2px]">
          <ResultRevealOverlay room={room} myPlayerId={playerId} practice={practice} onPlayAgain={leave} />
        </div>
      )}

      {/* Cancelled Overlay */}
      {room.phase === "CANCELLED" && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-midnight/75">
          <div className="hud-panel rounded-2xl p-6 max-w-md text-center space-y-4 border border-crimson/40">
            <h2 className="font-display font-bold text-2xl text-crimson">FLIGHT CANCELLED</h2>
            <p className="text-sm text-slate-300">
              {room.cancelReason ?? "Entropy request did not complete."}
            </p>
            <button type="button" onClick={leave} className="px-5 py-2.5 rounded-xl hud-btn-primary text-xs">
              Return to Terminal
            </button>
          </div>
        </div>
      )}

      {/* Accessibility Captions */}
      {accessibility.captionsEnabled && captionText && (
        <div
          className={`fixed ${room.phase === "LOBBY" ? "bottom-[40dvh] md:bottom-48" : "bottom-[4.8rem] md:bottom-9"} inset-x-0 z-30 flex justify-center px-4 pointer-events-none`}
        >
          <div className="bg-midnight/90 border border-white/15 px-4 py-1.5 rounded-lg text-xs text-slate-100 max-w-lg text-center">
            {captionText}
          </div>
        </div>
      )}

      <BoardingPassModal
        open={boardingPassOpen}
        room={room}
        passenger={myPlayer}
        onClose={() => setBoardingPassOpen(false)}
      />

      <ChatDrawer
        roomId={room.roomId}
        messages={room.chatMessages}
        open={chatOpen}
        onClose={() => setChatOpen(false)}
      />
    </div>
  );
}
