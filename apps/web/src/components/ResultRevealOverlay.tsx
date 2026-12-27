import { useState } from "react";
import { motion } from "framer-motion";
import { Download, ShieldCheck, Share2, Copy, RotateCcw, Award } from "lucide-react";
import type { RoomStateSnapshot } from "@flight404/game-types";
import { formatProbability, getAchievement, getAvatar } from "@flight404/shared";
import { generateResultCardPng, type CardFormat } from "../game/resultCard";
import { useGameStore } from "../stores/useGameStore";

interface ResultRevealOverlayProps {
  practice?: boolean;
  room: RoomStateSnapshot;
  myPlayerId?: string;
  onPlayAgain: () => void;
}

export function ResultRevealOverlay({ room, myPlayerId, onPlayAgain, practice }: ResultRevealOverlayProps) {
  const reduced = useGameStore((s) => s.accessibility.reducedMotion);
  const [format, setFormat] = useState<CardFormat>("x");
  const setRoute = useGameStore((s) => s.setRoute);
  const pushToast = useGameStore((s) => s.pushToast);

  const myResult = room.results.find((r) => r.playerId === myPlayerId);
  const survivors = room.results.filter((r) => r.survived);

  const downloadCard = () => {
    if (!myResult) return;
    const dataUrl = generateResultCardPng({
      format,
      flightNumber: room.flightNumber,
      passengerCount: room.passengers.length,
      survivorCount: room.survivorCount,
      entry: myResult,
      randomnessMode: room.randomnessMode,
    });
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `flight404-${room.flightNumber}-${format}.png`;
    a.click();
    pushToast("Result card downloaded!", "success");
  };

  const shareOnX = () => {
    const line = myResult?.tradedAwaySurvival
      ? `I traded my survival away on Flight 404 (${myResult.originalSeat} → ${myResult.finalSeat})! `
      : myResult?.savedByExchange
        ? `My seat exchange SAVED ME on Flight 404 (${myResult.originalSeat} → ${myResult.finalSeat})! `
        : myResult?.survived
          ? `I SURVIVED Flight 404 (${room.flightNumber}) in seat ${myResult.finalSeat}! `
          : `Flight Over on Flight 404 (${room.flightNumber}). `;
    const text = `${line}${room.survivorCount}/${room.passengers.length} survived (${formatProbability(
      room.survivorCount,
      room.passengers.length,
    )} odds). Powered by Pyth Entropy.`;
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  const copyVerifyLink = () => {
    const url = `${window.location.origin}/?verify=${encodeURIComponent(room.flightId)}`;
    void navigator.clipboard.writeText(url);
    pushToast("Verification link copied!", "success");
  };

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-2xl mx-auto hud-panel rounded-3xl p-5 sm:p-7 shadow-2xl border border-white/15"
    >
      {/* Headline Outcome */}
      <div className="text-center space-y-2 mb-6">
        <div className="text-[11px] font-mono tracking-[0.22em] text-slate-400 uppercase">
          {room.flightNumber} • {room.revealedFlightDurationSec ?? "—"}s Flight • Crash Site:{" "}
          {room.cosmetics.crashEnvironment}
        </div>
        {myResult ? (
          <>
            <h2
              className={`font-display font-bold text-4xl sm:text-5xl tracking-wider ${
                myResult.survived ? "text-lavender" : "text-crimson"
              }`}
            >
              {myResult.survived ? "YOU SURVIVED." : "FLIGHT OVER."}
            </h2>
            {myResult.tradedAwaySurvival && (
              <div className="inline-block px-3.5 py-1.5 rounded-full bg-crimson/15 border border-crimson/40 text-[#FCA5A5] text-xs font-semibold">
                YOUR ORIGINAL SEAT SURVIVED ({myResult.originalSeat} → {myResult.finalSeat}). You traded it
                away!
              </div>
            )}
            {myResult.savedByExchange && (
              <div className="inline-block px-3.5 py-1.5 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/40 text-[#86EFAC] text-xs font-semibold">
                YOUR SEAT EXCHANGE SAVED YOU! ({myResult.originalSeat} → {myResult.finalSeat})
              </div>
            )}
            {!myResult.tradedAwaySurvival && !myResult.savedByExchange && (
              <p className="text-sm text-slate-300">
                Seat <span className="font-mono font-bold text-white">{myResult.finalSeat}</span> · Odds:{" "}
                <span className="font-mono text-lavender">
                  {formatProbability(room.survivorCount, room.passengers.length)}
                </span>
              </p>
            )}
          </>
        ) : (
          <h2 className="font-display font-bold text-3xl text-lavender">SURVIVORS LOCATED</h2>
        )}
      </div>

      {/* Survivors Grid */}
      <div className="mb-6">
        <div className="text-[11px] font-mono uppercase tracking-widest text-lavender mb-2.5">
          Winning Seats ({survivors.length}/{room.passengers.length})
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {survivors.map((s, idx) => {
            const av = getAvatar(s.avatarId);
            return (
              <motion.div
                key={s.playerId}
                initial={reduced ? false : { opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: reduced ? 0 : Math.min(1.6, idx * 0.16) }}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-primary/10 border border-lavender/30"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-8 h-8 rounded-full flex items-center justify-center text-base"
                    style={{ backgroundColor: av.color + "50" }}
                  >
                    {av.emoji}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-white">{s.displayName}</div>
                    <div className="text-[10px] text-[#86EFAC] font-mono">SURVIVOR</div>
                  </div>
                </div>
                <span className="font-display font-bold text-xl text-lavender">{s.finalSeat}</span>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Unlocked Achievements */}
      {myResult && myResult.unlockedAchievements.length > 0 && (
        <div className="mb-5 p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[#F59E0B] mb-2">
            <Award className="w-3.5 h-3.5" /> Achievements Unlocked
          </div>
          <div className="flex flex-wrap gap-1.5">
            {myResult.unlockedAchievements.map((id) => {
              const ach = getAchievement(id);
              return ach ? (
                <span
                  key={id}
                  className="px-2 py-0.5 rounded-full bg-white/10 text-xs text-white font-medium"
                >
                  {ach.title}
                </span>
              ) : null;
            })}
          </div>
        </div>
      )}

      {/* Share Card Controls */}
      {myResult && !practice && (
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5 p-3 rounded-xl bg-white/5 border border-white/10">
          <div className="flex items-center gap-1.5">
            {(["x", "square", "story"] as CardFormat[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono uppercase ${
                  format === f
                    ? "bg-lavender text-midnight font-bold"
                    : "bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                {f === "x" ? "1200×675" : f === "square" ? "1080×1080" : "1080×1920"}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={downloadCard}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Card PNG
            </button>
            <button
              type="button"
              onClick={shareOnX}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" /> Share on X
            </button>
          </div>
        </div>
      )}

      {/* Primary Footer Actions */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {!practice && (
          <>
            <button
              type="button"
              onClick={() => setRoute("verify", room.flightId)}
              className="px-4 py-2.5 rounded-xl bg-lavender/15 border border-lavender/40 text-lavender hover:bg-lavender/25 text-xs font-semibold flex items-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4" /> Verify Flight
            </button>
            <button
              type="button"
              onClick={copyVerifyLink}
              className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 hover:bg-white/10 text-xs font-semibold flex items-center gap-1.5"
            >
              <Copy className="w-4 h-4" /> Copy Link
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onPlayAgain}
          className="px-5 py-2.5 rounded-xl hud-btn-primary text-xs flex items-center gap-1.5"
        >
          <RotateCcw className="w-4 h-4" /> {practice ? "Exit practice" : "Board Another Flight"}
        </button>
      </div>
    </motion.div>
  );
}
