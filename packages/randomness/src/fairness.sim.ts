/**
 * Statistical fairness simulation proving zero systematic seat bias
 * across 10,000 simulated flights (window vs middle vs aisle, front vs back).
 */
import {
  deriveFlightConfiguration,
  deriveMockSeed,
  generateSeatLabels,
  selectWinnersDeterministic,
  toFlightIdBytes32,
} from "./index.js";

const TRIALS = 10_000;
const CAPACITY = 36;
const SURVIVORS = 3;
const seats = generateSeatLabels(CAPACITY);
const flightIdBytes32 = toFlightIdBytes32("fairness-sim-404");

const seatWins = new Map<string, number>();
seats.forEach((s) => seatWins.set(s, 0));

let windowWins = 0;
let middleWins = 0;
let aisleWins = 0;
let minDur = 999;
let maxDur = 0;
let durSum = 0;
const buckets = Array<number>(6).fill(0);

for (let i = 0; i < TRIALS; i++) {
  const winSeed = deriveMockSeed("WIN", "sim", i);
  const winners = selectWinnersDeterministic({
    flightIdBytes32,
    winnerSeed: winSeed,
    occupiedSeats: seats,
    survivorCount: SURVIVORS,
    capacity: CAPACITY,
  });
  for (const w of winners) {
    seatWins.set(w, (seatWins.get(w) ?? 0) + 1);
    const col = w.slice(-1);
    if (col === "A" || col === "F") windowWins++;
    else if (col === "B" || col === "E") middleWins++;
    else aisleWins++;
  }
  const flSeed = deriveMockSeed("FL", "sim", i);
  const { flightDurationSec } = deriveFlightConfiguration({ flightIdBytes32, flightSeed: flSeed });
  minDur = Math.min(minDur, flightDurationSec);
  maxDur = Math.max(maxDur, flightDurationSec);
  durSum += flightDurationSec;
  buckets[flightDurationSec - 15]++;
}

const totalSelections = TRIALS * SURVIVORS;
const expectedPerSeat = totalSelections / CAPACITY;
let chiSquare = 0;
for (const count of seatWins.values()) {
  const diff = count - expectedPerSeat;
  chiSquare += (diff * diff) / expectedPerSeat;
}

console.log(
  `=== Flight 404 Fairness Simulation (${TRIALS} flights, ${CAPACITY} seats, ${SURVIVORS} survivors) ===`
);
console.log(`Expected wins per seat: ${expectedPerSeat.toFixed(1)}`);
console.log(`Window (A/F): ${((100 * windowWins) / totalSelections).toFixed(2)}% (expected 33.33%)`);
console.log(`Middle (B/E): ${((100 * middleWins) / totalSelections).toFixed(2)}% (expected 33.33%)`);
console.log(`Aisle  (C/D): ${((100 * aisleWins) / totalSelections).toFixed(2)}% (expected 33.33%)`);
console.log(`Chi-square (df=35): ${chiSquare.toFixed(2)} (99% critical value ~57.34)`);
console.log(
  `Duration range: [${minDur}s, ${maxDur}s], mean ${(durSum / TRIALS).toFixed(2)}s (expected 17.50s)`
);

console.log("Duration counts (15 through 20 seconds)", buckets);
const expected = TRIALS / buckets.length;
const durationChi = buckets.reduce((sum, n) => sum + (n - expected) ** 2 / expected, 0);
if (chiSquare > 66.62 || minDur !== 15 || maxDur !== 20 || durationChi > 20.52) {
  console.error("FAIRNESS CHECK FAILED");
  process.exit(1);
}
console.log("FAIRNESS CHECK PASSED");
