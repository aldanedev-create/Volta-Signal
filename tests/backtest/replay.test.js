import { test } from "node:test";
import assert from "node:assert/strict";
import { replay } from "../../assets/js/backtest/replay.js";
import { createConfig } from "../../assets/js/config.js";

/** @param {number} i */
function flatCandle(i) {
  return { time: 1735000000 + i * 60, open: 100, high: 100, low: 100, close: 100 };
}

/** @param {number} i @param {number} close */
function trendCandle(i, close) {
  return {
    time: 1735000000 + i * 60,
    open: close - 0.1,
    high: close + 0.2,
    low: close - 0.2,
    close,
  };
}

test("replay returns [] for empty input", () => {
  const config = createConfig();
  assert.deepEqual(replay({ candles: [], config }), []);
});

test("replay emits no signals for a flat series", () => {
  const config = createConfig();
  const candles = Array.from({ length: 60 }, (_, i) => flatCandle(i));
  assert.deepEqual(replay({ candles, config }), []);
});

test("replay emits at least one RISE on a rising series", () => {
  const config = createConfig();
  const shape = [100, 100.5, 101, 101.5, 102, 101.5, 102, 102.5, 102, 102.15];
  const closes = [];
  for (let cycle = 0; cycle < 5; cycle++) {
    const offset = cycle * 2;
    for (const c of shape) closes.push(c + offset);
  }
  const candles = closes.map((c, i) => trendCandle(i, c));
  const signals = replay({ candles, config });
  assert.ok(signals.length >= 1, `expected ≥1 signal, got ${signals.length}`);
  assert.ok(signals.some((s) => s.signal.direction === "RISE"));
});

test("replay never emits WAIT", () => {
  const config = createConfig();
  const shape = [100, 100.5, 101, 101.5, 102, 101.5, 102, 102.5, 102, 102.15];
  const closes = [];
  for (let cycle = 0; cycle < 5; cycle++) {
    const offset = cycle * 2;
    for (const c of shape) closes.push(c + offset);
  }
  const candles = closes.map((c, i) => trendCandle(i, c));
  for (const s of replay({ candles, config })) {
    assert.notEqual(s.signal.direction, "WAIT");
  }
});
