import { test } from "node:test";
import assert from "node:assert/strict";
import { atr, latestAtr } from "../../assets/js/indicators/atr.js";

/**
 * @param {number} o
 * @param {number} h
 * @param {number} l
 * @param {number} c
 * @param {number} [time]
 */
function candle(o, h, l, c, time = 0) {
  return { time, open: o, high: h, low: l, close: c };
}

test("atr with period 3 matches hand-computed Wilder values", () => {
  // TR sequence:
  //   c0: H-L = 12-9 = 3
  //   c1: max(13-10, |13-11|, |10-11|) = max(3,2,1) = 3
  //   c2: max(14-11, |14-12|, |11-12|) = max(3,2,1) = 3
  //   c3: max(15-11, |15-13|, |11-13|) = max(4,2,2) = 4
  //   c4: max(16-13, |16-14|, |13-14|) = max(3,2,1) = 3
  // seed at idx 2 = (3+3+3)/3 = 3
  // idx 3: (3*2 + 4)/3 = 10/3
  // idx 4: (10/3 * 2 + 3)/3 = 29/9
  const candles = [
    candle(10, 12, 9, 11, 60),
    candle(11, 13, 10, 12, 120),
    candle(12, 14, 11, 13, 180),
    candle(13, 15, 11, 14, 240),
    candle(14, 16, 13, 15, 300),
  ];
  const result = atr(candles, 3);
  assert.equal(result[0], null);
  assert.equal(result[1], null);
  assert.equal(result[2], 3);
  assert.ok(Math.abs((result[3] ?? 0) - 10 / 3) < 1e-9);
  assert.ok(Math.abs((result[4] ?? 0) - 29 / 9) < 1e-9);
});

test("atr returns all nulls when history is too short", () => {
  assert.deepEqual(atr([candle(1, 2, 0.5, 1.5)], 3), [null]);
  assert.deepEqual(atr([], 3), []);
});

test("atr handles gap up via previous close term", () => {
  // c0: TR = 1 (H-L = 2-1)
  // c1 gaps up: prevClose=1.5, H=10, L=9, C=9.5 → TR = max(1, 8.5, 7.5) = 8.5
  // period 1 → Wilder smoothing with period 1 reduces to plain TR
  const candles = [candle(1, 2, 1, 1.5), candle(9.5, 10, 9, 9.5)];
  const result = atr(candles, 1);
  assert.equal(result[0], 1);
  assert.equal(result[1], 8.5);
});

test("latestAtr returns the last computable value", () => {
  const candles = [
    candle(10, 12, 9, 11),
    candle(11, 13, 10, 12),
    candle(12, 14, 11, 13),
  ];
  assert.equal(latestAtr(candles, 3), 3);
  assert.equal(latestAtr(candles.slice(0, 2), 3), null);
});

test("atr rejects invalid periods", () => {
  assert.throws(() => atr([candle(1, 2, 0.5, 1.5)], 0));
  assert.throws(() => atr([candle(1, 2, 0.5, 1.5)], 1.5));
  assert.throws(() => atr([candle(1, 2, 0.5, 1.5)], -1));
});

test("atr produces no NaN/Infinity for finite candles", () => {
  const candles = [
    candle(10, 11, 9.5, 10.5),
    candle(10.5, 11.2, 10, 11),
    candle(11, 11.8, 10.5, 11.5),
    candle(11.5, 12.1, 11, 12),
    candle(12, 12.5, 11.5, 12.2),
  ];
  const result = atr(candles, 3);
  for (const v of result) {
    if (v !== null) {
      assert.ok(Number.isFinite(v), `non-finite: ${v}`);
    }
  }
});
