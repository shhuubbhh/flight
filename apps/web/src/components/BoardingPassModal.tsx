import { motion, AnimatePresence } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { Plane, ShieldCheck, AlertTriangle, X } from "lucide-react";
import type { RoomPassenger, RoomStateSnapshot } from "@flight404/game-types";
import { getAvatar } from "@flight404/shared";

interface BoardingPassModalProps {
  open: boolean;
  room: RoomStateSnapshot;
  passenger: RoomPassenger | undefined;
  onClose: () => void;
}

export function BoardingPassModal({ open, room, passenger, onClose }: BoardingPassModalProps) {
  if (!passenger) return null;
  const avatar = getAvatar(passenger.avatarId);
  const isMock = room.randomnessMode === "MOCK";
  const seat = passenger.currentSeat ?? passenger.originalSeat ?? "—";
  const qrPayload = JSON.stringify({
    f: room.flightNumber,
    id: room.flightId,
    g: room.gate,
    v: room.algorithmVersion,
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040914]/75 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ y: -90, rotateX: 25, opacity: 0, scale: 0.92 }}
            animate={{ y: 0, rotateX: 0, opacity: 1, scale: 1 }}
            exit={{ y: 60, opacity: 0, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 210, damping: 22 }}
            className="w-full max-w-xl rounded-2xl overflow-hidden shadow-2xl border border-[#38BDF8]/40 bg-[#F8FAFC] text-[#080F1E]"
          >
            {/* Header Strip */}
            <div className="bg-gradient-to-r from-[#080F1E] to-[#14243D] text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Plane className="w-5 h-5 text-[#38BDF8] -rotate-45" />
                <div>
                  <div className="font-display font-bold tracking-[0.14em] text-sm">
                    FLIGHT 404 • BOARDING PASS
                  </div>
                  <div className="text-[11px] text-slate-300 font-mono">
                    {room.flightNumber} · {room.roomName}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close boarding pass"
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 grid sm:grid-cols-[1fr_auto] gap-6 items-center ticket-notch-l ticket-notch-r">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-full flex items-center justify-center text-xl shadow"
                    style={{ backgroundColor: avatar.color }}
                  >
                    {avatar.emoji}
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold">
                      Passenger
                    </div>
                    <div className="text-lg font-bold leading-tight">{passenger.displayName}</div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 border-y border-dashed border-slate-300 py-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold">
                      Seat
                    </div>
                    <div className="text-3xl font-display font-bold text-[#0284C7]">{seat}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold">
                      Gate
                    </div>
                    <div className="text-2xl font-mono font-bold text-[#0F172A]">{room.gate}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold">
                      Survivors
                    </div>
                    <div className="text-2xl font-mono font-bold text-[#16A34A]">
                      {room.survivorCount}/{room.passengers.length}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  {isMock ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-semibold border border-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {room.roomId === "solo" ? "SOLO PRACTICE" : "MOCK DEV SEED"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 font-semibold border border-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Pyth Entropy Verified
                    </span>
                  )}
                  <span className="font-mono text-[11px] text-slate-500">
                    Seq #{room.entropyRequests.SEAT_ASSIGNMENT.sequenceNumber}
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-center gap-2 sm:border-l sm:border-dashed sm:border-slate-300 sm:pl-6">
                <div className="p-2 bg-white rounded-xl border border-slate-200 shadow-sm">
                  <QRCodeSVG value={qrPayload} size={104} level="M" fgColor="#080F1E" />
                </div>
                <span className="text-[10px] font-mono text-slate-500 uppercase">
                  Ref: {room.roomCode}
                </span>
              </div>
            </div>

            <div className="bg-slate-100 px-6 py-3 flex items-center justify-between text-xs text-slate-600">
              <span>{passenger.originalSeat && passenger.currentSeat !== passenger.originalSeat ? `Original seat: ${passenger.originalSeat}` : "Seat exchange opens shortly"}</span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-lg bg-[#080F1E] text-white font-semibold hover:bg-[#14243D] transition"
              >
                Enter Cabin
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
