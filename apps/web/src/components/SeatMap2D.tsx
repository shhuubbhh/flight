import { useMemo } from "react";
import type { AircraftCapacity, RoomPassenger } from "@flight404/game-types";
import { buildSeatLayout, getAvatar } from "@flight404/shared";

interface SeatMap2DProps {
  capacity: AircraftCapacity;
  passengers: RoomPassenger[];
  myPlayerId?: string;
  selectedSeat: string | null;
  winningSeats: string[];
  revealMode?: boolean;
  onSelectSeat?: (seat: string) => void;
}

export function SeatMap2D({
  capacity,
  passengers,
  myPlayerId,
  selectedSeat,
  winningSeats,
  revealMode = false,
  onSelectSeat,
}: SeatMap2DProps) {
  const layout = useMemo(() => buildSeatLayout(capacity), [capacity]);
  const rows = Math.ceil(capacity / 6);
  const winSet = useMemo(() => new Set(winningSeats), [winningSeats]);

  const bySeat = useMemo(() => {
    const m = new Map<string, RoomPassenger>();
    for (const p of passengers) {
      const s = p.currentSeat ?? p.finalSeat;
      if (s) m.set(s, p);
    }
    return m;
  }, [passengers]);

  const seatsByRow = useMemo(() => {
    const grouped: Array<typeof layout> = [];
    for (let r = 1; r <= rows; r++) {
      grouped.push(layout.filter((s) => s.row === r));
    }
    return grouped;
  }, [layout, rows]);

  return (
    <div className="w-full max-w-md mx-auto hud-panel rounded-2xl p-4 overflow-y-auto max-h-[62vh]">
      <div className="text-center text-[10px] font-mono tracking-[0.22em] text-slate-400 uppercase mb-3">
        ▲ Cockpit Forward ▲
      </div>

      <div className="grid grid-cols-[1fr_1fr_1fr_28px_1fr_1fr_1fr] gap-1.5 text-center text-[10px] font-mono text-slate-400 mb-2">
        <span>A</span>
        <span>B</span>
        <span>C</span>
        <span />
        <span>D</span>
        <span>E</span>
        <span>F</span>
      </div>

      <div className="space-y-1.5">
        {seatsByRow.map((rowSeats, rIdx) => {
          const left = rowSeats.filter((s) => s.side === "left");
          const right = rowSeats.filter((s) => s.side === "right");
          const renderSeat = (label: string) => {
            const p = bySeat.get(label);
            const isMine = Boolean(p && p.id === myPlayerId);
            const isSelected = selectedSeat === label;
            const isWin = revealMode && winSet.has(label);
            const avatar = p ? getAvatar(p.avatarId) : null;

            let cls =
              "bg-[#0B1629] border-slate-700/60 text-slate-500 hover:border-slate-500";
            if (isWin) {
              cls = "bg-[#22C55E] border-white text-[#041409] shadow-[0_0_16px_rgba(34,197,94,0.7)]";
            } else if (revealMode) {
              cls = p
                ? "bg-[#1A2639] border-slate-700 text-slate-400"
                : "bg-[#070D19] border-slate-800/50 text-slate-700";
            } else if (isMine) {
              cls = "bg-[#38BDF8] border-white text-[#04101f] font-bold shadow-[0_0_14px_rgba(56,189,248,0.6)]";
            } else if (isSelected) {
              cls = "bg-[#F59E0B] border-white text-[#1c1002] font-bold";
            } else if (p) {
              cls = "bg-[#1C3559] border-[#38BDF8]/40 text-white hover:border-[#F59E0B]";
            }

            return (
              <button
                key={label}
                type="button"
                disabled={!p || isMine || !myPlayerId || revealMode} onClick={() => onSelectSeat?.(label)}
                title={p ? `${label}: ${p.displayName}` : `${label}: Empty`}
                className={`h-10 rounded-lg border text-[11px] font-mono transition flex flex-col items-center justify-center leading-none ${cls}`}
              >
                <span>{label}</span>
                {avatar && !isWin && (
                  <span className="text-[10px] mt-0.5">{avatar.emoji}</span>
                )}
                {isWin && <span className="text-[8px] font-bold mt-0.5">WIN</span>}
              </button>
            );
          };

          return (
            <div key={rIdx} className="grid grid-cols-[1fr_1fr_1fr_28px_1fr_1fr_1fr] gap-1.5 items-center">
              {left.map((s) => renderSeat(s.label))}
              <div className="text-center text-[10px] font-mono text-slate-600">{rIdx + 1}</div>
              {right.map((s) => renderSeat(s.label))}
            </div>
          );
        })}
      </div>

      {/* Legend (color-independent labels for accessibility) */}
      <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-center gap-3 text-[10px] text-slate-300">
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded bg-[#38BDF8]" /> Your Seat
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded bg-[#1C3559] border border-[#38BDF8]/40" /> Occupied
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded bg-[#F59E0B]" /> Selected
        </span>
        {revealMode && (
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded bg-[#22C55E]" /> Survivor
          </span>
        )}
      </div>
    </div>
  );
}
