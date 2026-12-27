import { useRef, useState } from "react";
import { Copy, Link2, Users, X } from "lucide-react";
import type { RoomStateSnapshot } from "@flight404/game-types";
import { getAvatar } from "@flight404/shared";
import { socketClient } from "../multiplayer/socketClient";
import { useGameStore } from "../stores/useGameStore";

export function inviteCode() {
  const code = new URLSearchParams(location.search).get("join")?.toUpperCase();
  return code && /^[A-Z0-9]{6}$/.test(code) ? code : "";
}

export function LobbyCode({ code }: { code: string }) {
  const toast = useGameStore((s) => s.pushToast);
  async function copy(invite = false) {
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set("join", code);
    const value = invite ? url.href : code;
    try {
      await navigator.clipboard.writeText(value);
      toast(invite ? "Invitation link copied!" : "Room code copied!", "success");
    } catch {
      window.prompt(invite ? "Copy this invitation link" : "Copy this room code", value);
    }
  }
  return (
    <section
      aria-label="Room invitation"
      className="pointer-events-auto mx-auto mb-2 lg:absolute lg:top-0 lg:left-1/2 lg:-translate-x-1/2 w-fit rounded-2xl border border-lavender/45 bg-gradient-to-br from-[#462477]/95 via-storm/95 to-deep/95 px-5 py-2 text-center shadow-[0_5px_24px_#8b5cf640] backdrop-blur-md"
    >
      <div className="text-[10px] font-mono tracking-[.26em] text-flash">ROOM CODE</div>
      <button
        onClick={() => void copy()}
        title="Copy room code"
        className="block mx-auto pl-[.14em] font-mono font-bold tracking-[.14em] text-[32px] lg:text-[42px] text-pearl leading-tight"
      >
        {code}
      </button>
      <div className="flex justify-center gap-2 text-xs font-semibold mt-1">
        <button
          className="rounded-lg bg-lavender/15 px-3 py-2 flex items-center gap-2 hover:bg-lavender/25"
          onClick={() => void copy()}
        >
          <Copy size={14} />
          Copy
        </button>
        <button
          className="rounded-lg bg-primary/35 px-3 py-2 flex items-center gap-2 hover:bg-primary/50"
          title="Copy invitation link"
          onClick={() => void copy(true)}
        >
          <Link2 size={14} />
          Invite
        </button>
      </div>
    </section>
  );
}

export function PassengerManager({ room }: { room: RoomStateSnapshot }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const target = room.passengers.find((p) => p.id === selected && p.id !== room.hostId);
  const toast = useGameStore((s) => s.pushToast);
  async function remove() {
    if (!target || busy) return;
    setBusy(true);
    try {
      await socketClient.kickPlayer(room.roomId, target.id);
      dialog.current?.close();
      toast(target.displayName + " was removed from the flight.", "success");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to remove this passenger.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        onClick={() => dialog.current?.showModal()}
        className="flex items-center gap-1.5 rounded-lg text-xs border border-lavender/30 bg-lavender/10 hover:bg-lavender/20 px-3 py-2"
      >
        <Users size={14} />
        Passengers
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="passenger-title"
        onClose={() => {
          setSelected(null);
          setError("");
        }}
        className="m-auto w-[min(92vw,26rem)] max-h-[80dvh] rounded-2xl p-5 border border-lavender/30 bg-deep text-pearl shadow-2xl backdrop:bg-midnight/70 backdrop:backdrop-blur-sm"
      >
        <div className="flex justify-between items-center gap-2 mb-4">
          <h2 id="passenger-title" className="font-display font-bold text-xl">
            {target ? "Remove Passenger?" : "Passengers · " + room.passengers.length}
          </h2>
          <button onClick={() => dialog.current?.close()} className="p-1" aria-label="Close passengers">
            <X size={18} />
          </button>
        </div>
        {error && (
          <p className="text-rose-200 text-sm" role="alert">
            {error}
          </p>
        )}
        {target ? (
          <>
            <p className="break-words">
              Are you sure you want to remove {target.displayName} from this flight?
            </p>
            <div className="flex justify-end gap-2 text-sm mt-5">
              <button
                disabled={busy}
                className="rounded-lg bg-white/10 px-3 py-2"
                onClick={() => {
                  setSelected(null);
                  setError("");
                }}
              >
                Cancel
              </button>
              <button
                disabled={busy}
                className="rounded-lg hud-btn-primary px-3 py-2"
                onClick={() => void remove()}
              >
                Remove Passenger
              </button>
            </div>
          </>
        ) : (
          <ul className="divide-y divide-lavender/15">
            {room.passengers.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <span className="rounded-full bg-lavender/10 p-2 text-lg">{getAvatar(p.avatarId).emoji}</span>
                <div className="flex-1 min-w-0">
                  <strong className="block text-sm break-words">{p.displayName}</strong>
                  <span className={p.connected ? "text-xs text-emerald-300" : "text-xs text-lavender"}>
                    {p.connected ? "Connected" : "Disconnected"}
                  </span>
                </div>
                {p.id === room.hostId ? (
                  <span className="text-xs tracking-widest text-lavender">HOST</span>
                ) : (
                  <button
                    aria-label={"Kick " + p.displayName}
                    className="text-xs rounded-lg px-3 py-2 bg-lavender/10 hover:bg-crimson/20"
                    onClick={() => {
                      setSelected(p.id);
                      setError("");
                    }}
                  >
                    Kick
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </dialog>
    </>
  );
}
