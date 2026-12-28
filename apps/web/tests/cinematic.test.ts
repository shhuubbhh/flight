import { test } from "node:test";
import assert from "node:assert/strict";
import {
  showcase,
  cruiseLength,
  distantStrike,
  callout,
  contact,
  descent,
  elapsed,
  emergency,
  flash,
  random,
  strikes,
} from "../src/scenes/timeline";

test("showcase covers both sides by the earliest private endpoint and retimes known previews", () => {
  for (let seconds = 15; seconds <= 20; seconds++) {
    assert.equal(showcase(0, seconds), 0);
    assert.equal(showcase(seconds * 0.5, seconds), 0.5);
    assert.equal(showcase(seconds, seconds), 1);
    assert.equal(showcase(seconds), 1);
    const start = 1234567000;
    for (const offset of [0, emergency, emergency + descent]) {
      assert.equal(cruiseLength(start + (seconds + offset) * 1000, start, offset), seconds);
    }
  }
  assert.equal(showcase(-1), 0);
  assert.equal(showcase(7.5), 0.5);
  assert.ok(distantStrike + 0.49 < contact);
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
