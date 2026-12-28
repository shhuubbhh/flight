import {
  CRASH_DURATION_MS,
  MIN_FLIGHT_DURATION_SEC,
  MAX_FLIGHT_DURATION_SEC,
  MAYDAY_DURATION_MS,
  TAKEOFF_DURATION_MS,
  type GamePhase,
} from "@flight404/game-types";

export const departure = TAKEOFF_DURATION_MS / 1000;
export const emergency = MAYDAY_DURATION_MS / 1000;
export const descent = CRASH_DURATION_MS / 1000;
export const contact = descent - 2.1;
export const strikes = [1.2, 3.36] as const;
export const callout = 1.54;
export const clamp = (x: number) => Math.max(0, Math.min(x, 1));
export function ease(a: number, b: number, t: number) {
  const u = clamp((t - a) / (b - a));
  return u * u * (3 - 2 * u);
}
export function elapsed(phase: GamePhase, start: number, now: number) {
  return Math.max(0, (now - start) / 1000) + (phase === "WINNER_RANDOMNESS_PENDING" ? descent : 0);
}
export const distantStrike = 2.1;
// The authoritative snapshot withholds the endpoint during cruise. Reach the
// opposite broadside by the earliest possible endpoint and coast thereafter.
export function showcase(seconds: number, knownDuration?: number) {
  const span = knownDuration ?? MIN_FLIGHT_DURATION_SEC;
  return clamp(seconds / span);
}
export function cruiseLength(phaseStart: number, flightStart: number | null | undefined, offset: number) {
  return flightStart == null
    ? MIN_FLIGHT_DURATION_SEC
    : Math.max(
        MIN_FLIGHT_DURATION_SEC,
        Math.min(MAX_FLIGHT_DURATION_SEC, Math.round((phaseStart - flightStart) / 1000 - offset)),
      );
}
export function flash(t: number) {
  return (
    (1 - ease(0, 0.39, t - strikes[0])) * Number(t >= strikes[0]) +
    0.99 * (1 - ease(0, 0.55, t - strikes[1])) * Number(t >= strikes[1])
  );
}
export function frame() {
  return {
    seconds: 0,
    clock: 0,
    airport: 0,
    terrain: 0,
    travel: 0,
    storm: 0,
    flash: 0,
    impact: -1,
    veil: 0,
    shake: 0,
    bank: 0,
    still: false,
    gentle: false,
    noFlash: false,
    roll: 0,
    progress: 0,
  };
}
export type Frame = ReturnType<typeof frame>;
export function random(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
}
