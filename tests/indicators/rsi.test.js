import { test } from "node:test";
import assert from "node:assert/strict";
import { rsi, latestRsi } from "../../assets/js/indicators/rsi.js";

test("rsi with period 2 matches hand-computed Wilder values", () => {
  // closes: 1,2,3,2,3
  // seed at idx 2: gains=[1,1], losses=[0,0] → avgGain=1, avgLoss=0 → RSI=100
  // idx 3: change=-1 → avgGain=0.5, avgLoss=0.5 → RS=1 → RSI=50
  // idx 4: change=+1 → avgGain=0.75, avgLoss=0.25 → RS=3 → RSI=75
  const result = rsi([1, 2, 3, 2, 3], 2);
  assert.deepEqual(result, [null, null, 100, 50, 75]);
});

test("rsi handles flat prices as neutral (50)", () => {
  const result = rsi([100, 100, 100, 100, 100], 2);
  assert.deepEqual(result, [null, null, 50, 50, 50]);
});

test("rsi handles all-losses as 0", () => {
  const result = rsi([5, 4, 3, 2, 1], 2);
  assert.deepEqual(result, [null, null, 0, 0, 0]);
});

test("rsi returns all nulls when history is insufficient", () => {
  assert.deepEqual(rsi([1, 2, 3], 3), [null, null, null]); // needs period+1 closes
  assert.deepEqual(rsi([1, 2], 2), [null, null]);
  assert.deepEqual(rsi([], 14), []);
});

test("latestRsi returns the last computable value", () => {
  assert.equal(latestRsi([1, 2, 3, 2, 3], 2), 75);
  assert.equal(latestRsi([1, 2], 2), null);
});

test("rsi rejects invalid periods", () => {
  assert.throws(() => rsi([1, 2, 3], 0));
  assert.throws(() => rsi([1, 2, 3], 1.5));
  assert.throws(() => rsi([1, 2, 3], -3));
});

test("rsi stays within [0, 100] for finite input", () => {
  const closes = [10, 10.5, 10.2, 10.8, 10.6, 11.0, 10.9, 11.2, 11.5, 11.4];
  const result = rsi(closes, 3);
  for (const v of result) {
    if (v !== null) {
      assert.ok(v >= 0 && v <= 100, `out of range: ${v}`);
      assert.ok(Number.isFinite(v), `non-finite: ${v}`);
    }
  }
});
