import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeftRight, X } from "lucide-react";
import { getAvatar } from "@flight404/shared";
import type { RoomPassenger, RoomStateSnapshot } from "@flight404/game-types";
import { socketClient } from "../multiplayer/socketClient";
import { useGameStore } from "../stores/useGameStore";
import { soundEngine } from "../audio/SoundEngine";

export const swapInstructions =
  "Want to change your seat? Select another passenger's seat to request a swap. Both passengers must agree before the exchange is completed.";

interface Props {
  room: RoomStateSnapshot;
  me?: RoomPassenger;
  now: number;
  practice?: { next: () => void; swap: (seat: string) => void };
}

export function SeatSwap({ room, me, now, practice }: Props) {
  const [busy, setBusy] = useState(false);
  const selected = useGameStore((s) => s.selectedSeat);
  const select = useGameStore((s) => s.setSelectedSeat);
  const toast = useGameStore((s) => s.pushToast);
  const reduced = useGameStore((s) => s.accessibility.reducedMotion);
  const req = room.pendingExchanges.find((ex) => ex.receiverId === me?.id || ex.requesterId === me?.id);
  const incoming = req?.receiverId === me?.id;
  const other = req
    ? room.passengers.find((p) => p.id === (incoming ? req.requesterId : req.receiverId))
    : selected
      ? room.passengers.find((p) => p.currentSeat === selected && p.id !== me?.id)
      : undefined;
  const deadline = room.phaseDeadlineAt ?? now;
  const left = Math.max(0, deadline - now);
  const occupied =
    other && room.pendingExchanges.some((ex) => ex.receiverId === other.id || ex.requesterId === other.id);
  const unavailable = other && !practice && (!other.connected || other.isBot || occupied);
  async function act(action: "request" | "accept" | "reject" | "cancel") {
    if (busy || !left || !other?.currentSeat) return;
    setBusy(true);
    try {
      if (action === "request") {
        if (practice) {
          practice.swap(other.currentSeat);
          soundEngine.playSwapConfirm();
        } else await socketClient.requestExchange(room.roomId, other.currentSeat, other.id);
      } else if (req) {
        if (action === "accept") await socketClient.acceptExchange(room.roomId, req.id);
        if (action === "reject") await socketClient.rejectExchange(room.roomId, req.id);
        if (action === "cancel") await socketClient.cancelExchange(room.roomId, req.id);
      }
      select(null);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Swap failed", "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-3 shrink-0 z-30 pointer-events-none flex justify-center">
      {me && other && left > 0 ? (
        <motion.section
          key={req?.id ?? other.id}
          role="region"
          aria-label="Seat swap"
          aria-live="polite"
          initial={reduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="pointer-events-auto w-full max-w-sm hud-panel rounded-2xl p-3 border border-lavender/50 shadow-xl text-sm max-h-[49dvh] overflow-auto"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-lavender text-xs tracking-[.14em] font-bold">
              {req ? (incoming ? "SEAT SWAP REQUEST" : "SWAP REQUEST SENT") : "PROPOSE A SWAP"}
            </h3>
            {req ? (
              <span className="font-mono text-xs">{Math.ceil(left / 1000)}s left</span>
            ) : (
              <button aria-label="Clear seat selection" className="p-1" onClick={() => select(null)}>
                <X size={16} />
              </button>
            )}
          </div>
          {req && (
            <div
              role="progressbar"
              aria-label="Response time remaining"
              aria-valuenow={Math.ceil(left / 1000)}
              aria-valuemin={0}
              aria-valuemax={Math.ceil((deadline - req.createdAt) / 1000)}
              className="mt-2 h-1 rounded-full overflow-hidden bg-white/10"
            >
              <div
                className="h-full bg-lavender motion-safe:transition-[width]"
                style={{ width: Math.min(100, (100 * left) / Math.max(1, deadline - req.createdAt)) + "%" }}
              />
            </div>
          )}
          <div className="mt-2 flex items-center gap-2">
            <span className="text-xl rounded-full bg-lavender/15 p-1">{getAvatar(other.avatarId).emoji}</span>
            <span className="break-words min-w-0">
              {req && !incoming ? "Waiting for " : ""}
              <strong>{other.displayName}</strong>
              {req
                ? incoming
                  ? " wants to exchange seats with you."
                  : " to respond."
                : unavailable
                  ? " is unavailable."
                  : " is in this seat."}
            </span>
          </div>
          <div className="flex items-center justify-evenly text-center rounded-lg bg-black/20 my-2 py-1">
            {["Your seat", other.displayName + "'s seat"].map((label, i) => (
              <div key={i} className="contents">
                {i === 1 && <ArrowLeftRight className="text-lavender shrink-0" size={20} />}
                <div className="w-2/5">
                  <div className="truncate text-xs text-lavender">{label}</div>
                  <b className="font-mono text-xl">{i === 0 ? me.currentSeat : other.currentSeat}</b>
                </div>
              </div>
            ))}
          </div>
          <div className="flex gap-2 text-sm font-semibold">
            {(!req || incoming) && (
              <button
                disabled={busy || (!req && unavailable)}
                onClick={() => void act(req ? "accept" : "request")}
                className="hud-btn-primary flex-1 py-2.5 rounded-lg disabled:opacity-50"
              >
                {req ? "Accept Swap" : practice ? "Swap seats" : "Request Swap"}
              </button>
            )}
            {req && (
              <button
                disabled={busy}
                className="flex-1 border border-lavender/40 bg-lavender/10 hover:bg-lavender/20 py-2.5 rounded-lg"
                onClick={() => void act(incoming ? "reject" : "cancel")}
              >
                {incoming ? "Reject" : "Cancel request"}
              </button>
            )}
          </div>
        </motion.section>
      ) : (
        <div className="hud-panel rounded-xl px-4 py-2.5 max-w-xl text-sm flex flex-wrap sm:flex-nowrap gap-2 items-center">
          <p>{!me ? "Spectating seat exchange" : left ? swapInstructions : "Seat exchange closed"}</p>
          {practice && (
            <button
              className="hud-btn-primary pointer-events-auto shrink-0 rounded-lg text-xs px-3 py-2"
              onClick={practice.next}
            >
              Lock seats
            </button>
          )}
        </div>
      )}
    </div>
  );
}
