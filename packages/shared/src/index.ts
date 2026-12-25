import type { AchievementDefinition, AircraftCapacity } from "@flight404/game-types";

export interface AvatarOption {
  id: string;
  label: string;
  color: string;
  accent: string;
  badge: string;
  emoji: string;
}

export const AVATAR_CATALOG: AvatarOption[] = [
  { id: "pilot", label: "Captain", color: "#0EA5E9", accent: "#E0F2FE", badge: "CPT", emoji: "👨‍✈️" },
  { id: "nomad", label: "Nomad", color: "#F59E0B", accent: "#FEF3C7", badge: "NMD", emoji: "🧭" },
  { id: "astro", label: "Starlight", color: "#6366F1", accent: "#E0E7FF", badge: "AST", emoji: "🧑‍🚀" },
  { id: "ace", label: "Aviator", color: "#10B981", accent: "#D1FAE5", badge: "ACE", emoji: "🛩️" },
  { id: "scout", label: "Sky Scout", color: "#EC4899", accent: "#FCE7F3", badge: "SCT", emoji: "🎒" },
  { id: "coder", label: "Oracle", color: "#14B8A6", accent: "#CCFBF1", badge: "ORC", emoji: "💻" },
  { id: "chef", label: "First Class", color: "#F97316", accent: "#FFEDD5", badge: "1ST", emoji: "🕶️" },
  { id: "medic", label: "Rescue", color: "#EF4444", accent: "#FEE2E2", badge: "RSC", emoji: "⛑️" },
  { id: "artist", label: "Cloud Nine", color: "#A855F7", accent: "#F3E8FF", badge: "CLD", emoji: "🎧" },
  { id: "viking", label: "Storm Chaser", color: "#38BDF8", accent: "#BAE6FD", badge: "STM", emoji: "⚡" },
];

export function getAvatar(id: string): AvatarOption {
  return AVATAR_CATALOG.find((a) => a.id === id) ?? AVATAR_CATALOG[0];
}

export const SEAT_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

export interface SeatMeta {
  label: string;
  row: number;
  column: (typeof SEAT_LETTERS)[number];
  side: "left" | "right";
  positionType: "window" | "middle" | "aisle";
  isEmergencyRow: boolean;
  index: number;
}

export function buildSeatLayout(capacity: AircraftCapacity): SeatMeta[] {
  // For capacity 100, cabin uses 17 rows (102 physical slots) with last 2 blocked,
  // or cleanly generates exact seats matching seat-label indexing.
  const rows = Math.ceil(capacity / 6);
  const emergencyRow = Math.max(2, Math.floor(rows / 2));
  const seats: SeatMeta[] = [];
  let index = 0;

  for (let row = 1; row <= rows; row++) {
    for (const column of SEAT_LETTERS) {
      if (seats.length >= capacity) break;
      const side = column === "A" || column === "B" || column === "C" ? "left" : "right";
      const positionType =
        column === "A" || column === "F"
          ? "window"
          : column === "B" || column === "E"
            ? "middle"
            : "aisle";
      seats.push({
        label: `${row}${column}`,
        row,
        column,
        side,
        positionType,
        isEmergencyRow: row === emergencyRow,
        index,
      });
      index++;
    }
  }
  return seats;
}

export function isWindowSeat(seat: string | null | undefined): boolean {
  if (!seat) return false;
  return seat.endsWith("A") || seat.endsWith("F");
}

export function normalizeCapacityForRandomness(capacity: number): number {
  return Math.ceil(capacity / 6) * 6;
}

export const ACHIEVEMENTS: AchievementDefinition[] = [
  { id: "first_flight", title: "First Flight", description: "Complete your first Flight 404 voyage.", icon: "Plane", color: "#38BDF8" },
  { id: "first_survivor", title: "First Survivor", description: "Survive your first emergency landing.", icon: "ShieldCheck", color: "#22C55E" },
  { id: "lucky_passenger", title: "Lucky Passenger", description: "Survive when fewer than 15% of seats win.", icon: "Sparkles", color: "#F59E0B" },
  { id: "seat_trader", title: "Seat Trader", description: "Complete a mutual seat exchange and survive.", icon: "ArrowLeftRight", color: "#38BDF8" },
  { id: "worst_trade", title: "Worst Trade Ever", description: "Trade away a seat that went on to survive.", icon: "TrendingDown", color: "#EF4444" },
  { id: "against_all_odds", title: "Against All Odds", description: "Survive a flight with 24+ passengers and ≤ 2 survivors.", icon: "Flame", color: "#F97316" },
  { id: "frequent_flyer", title: "Frequent Flyer", description: "Complete 10 flights.", icon: "Award", color: "#6366F1" },
  { id: "streak_3", title: "Three Flight Streak", description: "Survive 3 flights in a row.", icon: "Zap", color: "#EAB308" },
  { id: "untouchable", title: "The Untouchable", description: "Survive 5 flights in a row.", icon: "Crown", color: "#22C55E" },
  { id: "window_warrior", title: "Window Seat Warrior", description: "Survive in a window seat (A or F).", icon: "Sun", color: "#0EA5E9" },
];

export function getAchievement(id: string): AchievementDefinition | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

export const QUICK_REACTIONS = [
  { id: "buckle", label: "Buckle up!", emoji: "🪑" },
  { id: "lucky", label: "Feeling lucky", emoji: "🍀" },
  { id: "sweat", label: "Turbulence!", emoji: "😅" },
  { id: "pray", label: "Trust the seed", emoji: "🙏" },
  { id: "trade", label: "Want to swap?", emoji: "🔄" },
  { id: "brace", label: "Brace!", emoji: "🚨" },
] as const;

export const QUICK_CHAT_PROMPTS = [
  "Anyone willing to exchange seats?",
  "I have a good feeling about my window seat.",
  "Trust me, you don't want that middle seat.",
  "May Pyth Entropy favor us all.",
] as const;

const BLOCKED_WORDS = ["fuck", "shit", "bitch", "asshole", "slur", "nigger", "faggot", "cunt"];

export function sanitizeText(input: string, maxLength: number): string {
  const cleaned = input
    .replace(/[\u0000-\u001F\u007F<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);

  let moderated = cleaned;
  for (const word of BLOCKED_WORDS) {
    const regex = new RegExp(`\\b${word}\\b`, "gi");
    moderated = moderated.replace(regex, "*".repeat(word.length));
  }
  return moderated;
}

export function sanitizeDisplayName(input: string): string {
  const cleaned = sanitizeText(input, 20).replace(/[^a-zA-Z0-9 _.-]/g, "");
  return cleaned.length >= 2 ? cleaned : "Passenger";
}

export function formatElapsedSeconds(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatProbability(survivors: number, total: number): string {
  if (total <= 0) return "0.00%";
  return `${((survivors / total) * 100).toFixed(2)}%`;
}

export function shortenHash(hash: string | null | undefined, head = 6, tail = 4): string {
  if (!hash) return "—";
  if (hash.length <= head + tail + 3) return hash;
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}
