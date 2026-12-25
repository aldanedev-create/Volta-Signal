import { test } from "node:test";
import assert from "node:assert/strict";
import { CandleStore } from "../../assets/js/deriv/candle-store.js";

test("setHistory sorts and deduplicates by time", () => {
  const store = new CandleStore();
  store.setGranularity("R_10", 60);
  store.setHistory("R_10", [
    { time: 300, open: 1, high: 1.1, low: 0.9, close: 1.05 },
    { time: 100, open: 1, high: 1.1, low: 0.9, close: 1.05 },
    { time: 200, open: 1, high: 1.1, low: 0.9, close: 1.05 },
    { time: 200, open: 2, high: 2.1, low: 1.9, close: 2.05 },
  ]);
  const candles = store.getCandles("R_10");
  assert.equal(candles.length, 3);
  assert.deepEqual(
    candles.map((c) => c.time),
    [100, 200, 300]
  );
  // Later duplicate wins.
  assert.equal(candles[1].close, 2.05);
});

test("setHistory rejects invalid candles", () => {
  const store = new CandleStore();
  store.setHistory("R_10", [
    { time: 100, open: 1, high: 0.5, low: 1.5, close: 1.05 }, // high < low
    { time: 150, open: 1, high: 1.1, low: 0.9, close: 1.05 },
    { time: 200, open: 1, high: 1.1, low: 0.9, close: 1.05 }, // valid
  ]);
  const candles = store.getCandles("R_10");
  assert.equal(candles.length, 2);
  assert.equal(candles[0].time, 150);
  assert.equal(candles[1].time, 200);
});

test("applyTick updates the forming candle", () => {
  const store = new CandleStore();
  store.setGranularity("R_10", 60);
  store.setHistory("R_10", [
    { time: 60, open: 1, high: 1.1, low: 0.9, close: 1.05 },
  ]);
  const result = store.applyTick("R_10", 90, 1.2);
  assert.equal(result.finalized, null);
  assert.ok(result.current);
  assert.equal(result.current.high, 1.2);
  assert.equal(result.current.close, 1.2);
  assert.equal(result.current.low, 0.9);
});

test("applyTick rolls over and finalizes previous candle", () => {
  const store = new CandleStore();
  store.setGranularity("R_10", 60);
  store.setHistory("R_10", [
    { time: 60, open: 1, high: 1.1, low: 0.9, close: 1.05 },
  ]);
  const result = store.applyTick("R_10", 130, 1.15); // new interval [120, 180)
  assert.ok(result.finalized);
  assert.equal(result.finalized.time, 60);
  assert.equal(result.finalized.close, 1.05);
  assert.ok(result.current);
  assert.equal(result.current.time, 120);
  assert.equal(result.current.open, 1.15);
});

test("applyTick ignores out-of-order ticks", () => {
  const store = new CandleStore();
  store.setGranularity("R_10", 60);
  store.setHistory("R_10", [
    { time: 120, open: 1, high: 1.1, low: 0.9, close: 1.05 },
  ]);
  const result = store.applyTick("R_10", 90, 1.2); // older interval
  assert.equal(result.finalized, null);
  assert.equal(store.getLatest("R_10")?.close, 1.05);
});

test("applyTick without history starts a fresh candle", () => {
  const store = new CandleStore();
  store.setGranularity("R_10", 60);
  const result = store.applyTick("R_10", 130, 5.0);
  assert.equal(result.finalized, null);
  assert.ok(result.current);
  assert.equal(result.current.time, 120);
  assert.equal(result.current.open, 5.0);
});
