import { test } from "node:test";
import assert from "node:assert/strict";
import { ema, latestEma } from "../../assets/js/indicators/ema.js";

test("ema returns nulls before warm-up and matches closed-form values", () => {
  // period 3, alpha = 0.5
  // seed at idx 2 = (1+2+3)/3 = 2
  // idx 3: 4*0.5 + 2*0.5 = 3
  // idx 4: 5*0.5 + 3*0.5 = 4
  const result = ema([1, 2, 3, 4, 5], 3);
  assert.deepEqual(result, [null, null, 2, 3, 4]);
});

test("ema returns all nulls when history is too short", () => {
  assert.deepEqual(ema([1, 2], 3), [null, null]);
  assert.deepEqual(ema([], 3), []);
});

test("ema with period 1 equals the input series", () => {
  assert.deepEqual(ema([5, 7, 9], 1), [5, 7, 9]);
});

test("latestEma returns the last computable value", () => {
  assert.equal(latestEma([1, 2, 3, 4, 5], 3), 4);
  assert.equal(latestEma([1, 2], 3), null);
});

test("ema rejects invalid periods", () => {
  assert.throws(() => ema([1, 2, 3], 0));
  assert.throws(() => ema([1, 2, 3], 1.5));
  assert.throws(() => ema([1, 2, 3], -3));
});

test("ema produces no NaN/Infinity for finite input", () => {
  const result = ema([10, 11, 10.5, 11.2, 11.5], 3);
  for (const v of result) {
    if (v !== null) {
      assert.ok(Number.isFinite(v), `unexpected non-finite value: ${v}`);
    }
  }
});
