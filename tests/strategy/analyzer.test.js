import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, minimumCandles } from "../../assets/js/strategy/analyzer.js";

const config = {
  emaFastPeriod: 3,
  emaSlowPeriod: 5,
  rsiPeriod: 3,
  atrPeriod: 3,
  candleGranularity: 60,
};

function candle(time, close) {
  return {
    time,
    open: close - 0.1,
    high: close + 0.2,
    low: close - 0.2,
    close,
  };
}

test("minimumCandles returns max of warm-up requirements", () => {
  assert.equal(minimumCandles(config), 5); // max(5, 4, 3)
});

test("analyze returns all indicators for a sufficiently-long uptrend", () => {
  const candles = [100, 100.5, 101, 101.5, 102, 101.5, 102, 102.5, 102, 102.15].map(
    (c, i) => candle(i * 60, c)
  );
  const result = analyze(candles, config);
  assert.equal(result.ready, true);
  if (!result.ready) return;
  assert.equal(result.snapshot.close, 102.15);
  assert.ok(result.snapshot.emaFast > result.snapshot.emaSlow);
  assert.ok(result.snapshot.rsi > 55 && result.snapshot.rsi < 70);
  assert.ok(result.snapshot.atr > 0);
  assert.ok(result.snapshot.atrNormalized > 0);
});

test("analyze reports warm-up when history is too short", () => {
  const candles = [100, 101, 102, 103].map((c, i) => candle(i * 60, c));
  const result = analyze(candles, config);
  assert.equal(result.ready, false);
  if (result.ready) return;
  assert.match(result.reason, /warm-up/);
});

test("analyze rejects empty input", () => {
  const result = analyze([], config);
  assert.equal(result.ready, false);
});

test("analyze rejects invalid last candle", () => {
  const candles = [100, 101, 102, 103, 104].map((c, i) => candle(i * 60, c));
  const bad = { time: 300, open: 100, high: 90, low: 110, close: 100 };
  candles[4] = bad;
  const result = analyze(candles, config);
  assert.equal(result.ready, false);
});
