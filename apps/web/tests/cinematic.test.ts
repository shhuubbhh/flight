import { test } from "node:test";
import assert from "node:assert/strict";
import {
  autoFlightShot,
  callout,
  contact,
  descent,
  elapsed,
  emergency,
  flash,
  random,
  strikes,
} from "../src/scenes/timeline";

test("the camera sequence uses fixed cues for all six possible endpoints", () => {
  assert.deepEqual([0, 4, 6.25, 8, 12, 15, 16, 17, 18, 19, 20].map(autoFlightShot), [
    "front",
    "side",
    "window",
    "wide",
    "chase",
    "chase",
    "chase",
    "chase",
    "chase",
    "chase",
    "chase",
  ]);
});

test("clients with clock skew and skipped frames agree on both strikes and water contact", () => {
  const serverStart = 1234567000;
  for (const phase of ["MAYDAY", "CRASH"] as const) {
    for (const moment of phase === "MAYDAY" ? [...strikes, callout] : [contact, descent]) {
      const clocks = [-17891, 0, 49806].map((offset) =>
        elapsed(phase, serverStart - offset, serverStart + moment * 1000 - offset),
      );
      assert.deepEqual(clocks, [moment, moment, moment]);
    }
  }
  assert.ok(strikes[0] < callout && callout < strikes[1] && strikes[1] < emergency);
  assert.equal(flash(0), 0);
  assert.equal(flash(strikes[0]), 1);
  assert.ok(flash(strikes[1]) > 0.9);
  assert.equal(flash(emergency), 0);
  assert.ok(descent - contact >= 2);
});
test("a late winner request snapshot continues past impact without restarting descent", () => {
  assert.equal(elapsed("WINNER_RANDOMNESS_PENDING", 2000, 2900), descent + 0.9);
  assert.equal(elapsed("TAKEOFF", 2000, 1750), 0);
});
test("the visual stream is deterministic and separate from game entropy", () => {
  const a = random(404),
    b = random(404),
    c = random(405);
  for (let i = 0; i < 100; i++) {
    const n = a();
    assert.equal(n, b());
    assert.notEqual(n, c());
  }
});
