import type { FlightResultEntry, RandomnessMode } from "@flight404/game-types";
import { formatProbability } from "@flight404/shared";

export type CardFormat = "x" | "square" | "story";

const DIMENSIONS: Record<CardFormat, { w: number; h: number }> = {
  x: { w: 1200, h: 675 },
  square: { w: 1080, h: 1080 },
  story: { w: 1080, h: 1920 },
};

export function generateResultCardPng(params: {
  format: CardFormat;
  flightNumber: string;
  passengerCount: number;
  survivorCount: number;
  entry: FlightResultEntry;
  randomnessMode: RandomnessMode;
}): string {
  const { format, flightNumber, passengerCount, survivorCount, entry, randomnessMode } = params;
  const { w, h } = DIMENSIONS[format];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  if (entry.survived) {
    grad.addColorStop(0, "#271342");
    grad.addColorStop(0.5, "#160d2b");
    grad.addColorStop(1, "#182137");
  } else {
    grad.addColorStop(0, "#1c0a0d");
    grad.addColorStop(0.5, "#090514");
    grad.addColorStop(1, "#1e1022");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const accent = entry.survived ? "#22C55E" : "#FF365E";

  // Subtle aviation grid
  ctx.strokeStyle = "rgba(196,181,253,0.08)";
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Outer card frame
  const pad = Math.round(w * 0.055);
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 3;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
  ctx.globalAlpha = 1;

  // Brand title
  const centerX = w / 2;
  let y = format === "story" ? 260 : format === "square" ? 150 : 120;

  ctx.textAlign = "center";
  ctx.fillStyle = "#C4B5FD";
  ctx.font = `700 ${format === "x" ? 28 : 34}px "Chakra Petch", sans-serif`;
  ctx.fillText(`FLIGHT 404  •  ${flightNumber}`, centerX, y);

  y += format === "story" ? 130 : 88;
  ctx.fillStyle = accent;
  ctx.font = `700 ${format === "x" ? 86 : 96}px "Chakra Petch", sans-serif`;
  ctx.fillText(entry.survived ? "SURVIVOR" : "FLIGHT OVER", centerX, y);

  y += format === "story" ? 95 : 64;
  ctx.fillStyle = "#F8F7FF";
  ctx.font = `600 ${format === "x" ? 36 : 42}px "Inter", sans-serif`;
  const tagline = entry.tradedAwaySurvival
    ? `"I traded my survival away. (${entry.originalSeat} → ${entry.finalSeat})"`
    : entry.savedByExchange
      ? `"My seat exchange saved me! (${entry.originalSeat} → ${entry.finalSeat})"`
      : entry.survived
        ? `"I beat the odds."`
        : `"Better luck next boarding."`;
  ctx.fillText(tagline, centerX, y);

  // Stats block
  const statsY = y + (format === "story" ? 130 : 75);
  const cols = [
    { label: "PASSENGER", value: entry.displayName },
    { label: "FINAL SEAT", value: entry.finalSeat },
    { label: "SURVIVORS", value: `${survivorCount} / ${passengerCount}` },
    { label: "ODDS", value: formatProbability(survivorCount, passengerCount) },
  ];

  const boxW = w - pad * 3;
  const startX = (w - boxW) / 2;
  ctx.fillStyle = "rgba(20, 36, 61, 0.72)";
  const boxH = format === "story" ? 420 : 170;
  ctx.fillRect(startX, statsY, boxW, boxH);
  ctx.strokeStyle = "rgba(148,163,184,0.28)";
  ctx.lineWidth = 2;
  ctx.strokeRect(startX, statsY, boxW, boxH);

  if (format === "story") {
    cols.forEach((c, idx) => {
      const cy = statsY + 75 + idx * 96;
      ctx.fillStyle = "#94A3B8";
      ctx.font = `600 22px "Inter", sans-serif`;
      ctx.fillText(c.label, centerX, cy - 26);
      ctx.fillStyle = "#F8F7FF";
      ctx.font = `700 44px "JetBrains Mono", monospace`;
      ctx.fillText(c.value, centerX, cy + 18);
    });
  } else {
    const colW = boxW / cols.length;
    cols.forEach((c, idx) => {
      const cx = startX + colW * idx + colW / 2;
      ctx.fillStyle = "#94A3B8";
      ctx.font = `600 18px "Inter", sans-serif`;
      ctx.fillText(c.label, cx, statsY + 58);
      ctx.fillStyle = "#F8F7FF";
      ctx.font = `700 ${format === "x" ? 30 : 28}px "JetBrains Mono", monospace`;
      ctx.fillText(c.value, cx, statsY + 112);
    });
  }

  // Footer attribution
  ctx.fillStyle = randomnessMode === "MOCK" ? "#F59E0B" : "#94A3B8";
  ctx.font = `600 22px "Inter", sans-serif`;
  ctx.fillText(
    randomnessMode === "MOCK"
      ? "MOCK RANDOMNESS — DEVELOPMENT MODE"
      : "Randomness powered by Pyth Entropy V2",
    centerX,
    h - pad - 34
  );

  return canvas.toDataURL("image/png");
}
