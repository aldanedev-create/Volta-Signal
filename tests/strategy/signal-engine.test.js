import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateRules,
  evaluateSignal,
  SignalTracker,
  dedupKeyFor,
} from "../../assets/js/strategy/signal-engine.js";

const config = {
  candleGranularity: 60,
  emaFastPeriod: 3,
  emaSlowPeriod: 5,
  rsiPeriod: 3,
  atrPeriod: 3,
  rsiMomentumThresholdRise: 55,
  rsiMomentumThresholdFall: 45,
  rsiOverboughtThreshold: 70,
  rsiOversoldThreshold: 30,
  atrMinNormalized: 0.0001,
  atrMaxNormalized: 0.05,
  cooldownSeconds: 60,
  staleDataThresholdMs: 5000,
};

const ctxBase = {
  symbol: "R_10",
  displayName: "Volatility 10",
  strategyVersion: "test-v1",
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

/** Produces a RISE candidate with the test config. */
function riseCandles() {
  return [100, 100.5, 101, 101.5, 102, 101.5, 102, 102.5, 102, 102.15].map(
    (c, i) => candle(i * 60, c)
  );
}

/** Mirror of riseCandles() → FALL candidate. */
function fallCandles() {
  return [100, 99.5, 99, 98.5, 98, 98.5, 98, 97.5, 98, 97.85].map(
    (c, i) => candle(i * 60, c)
  );
}

/**
 * Build a snapshot that satisfies the RISE precondition explicitly:
 *   emaFast > emaSlow, close > emaFast, rsi in (riseThreshold, overbought).
 */
function bullishSnapshot(overrides = {}) {
  return {
    close: 102,
    candleTime: 0,
    emaFast: 101,
    emaSlow: 99,
    rsi: 60,
    atr: 0.5,
    atrNormalized: 0.005,
    ...overrides,
  };
}

/**
 * Build a snapshot that satisfies the FALL precondition explicitly:
 *   emaFast < emaSlow, close < emaFast, rsi in (oversold, fallThreshold).
 */
function bearishSnapshot(overrides = {}) {
  return {
    close: 98,
    candleTime: 0,
    emaFast: 99,
    emaSlow: 101,
    rsi: 40,
    atr: 0.5,
    atrNormalized: 0.005,
    ...overrides,
  };
}

// ---- evaluateRules (pure snapshot tests) ----

test("evaluateRules returns RISE on a bullish snapshot", () => {
  const r = evaluateRules(bullishSnapshot(), config);
  assert.equal(r.direction, "RISE");
  assert.ok(r.reasons.length >= 3);
});

test("evaluateRules returns FALL on a bearish snapshot", () => {
  const r = evaluateRules(bearishSnapshot(), config);
  assert.equal(r.direction, "FALL");
});

test("evaluateRules returns WAIT when RSI is overbought", () => {
  // Bullish trend + close above fast EMA, but RSI beyond the overbought gate.
  const r = evaluateRules(bullishSnapshot({ rsi: 75 }), config);
  assert.equal(r.direction, "WAIT");
});

test("evaluateRules returns WAIT when trend and momentum disagree", () => {
  // Bullish EMA structure but RSI in the FALL band.
  const r = evaluateRules(bullishSnapshot({ rsi: 40 }), config);
  assert.equal(r.direction, "WAIT");
});

test("evaluateRules returns WAIT when close is below fast EMA despite bullish trend", () => {
  // EMA structure is bullish (fast > slow), but close is below emaFast.
  const r = evaluateRules(
    bullishSnapshot({ close: 99, emaFast: 101, emaSlow: 99.5 }),
    config
  );
  assert.equal(r.direction, "WAIT");
});

test("evaluateRules returns WAIT when RSI is oversold on a bearish setup", () => {
  // Bearish structure but RSI beyond the oversold gate.
  const r = evaluateRules(bearishSnapshot({ rsi: 25 }), config);
  assert.equal(r.direction, "WAIT");
});

// ---- evaluateSignal (full pipeline) ----

test("evaluateSignal returns WAIT with no candles", () => {
  const result = evaluateSignal({
    candles: [],
    config,
    context: { ...ctxBase, now: 0 },
  });
  assert.equal(result.direction, "WAIT");
  assert.deepEqual(result.reasons, ["no candles"]);
});

test("evaluateSignal returns WAIT when last candle has not yet closed", () => {
  const candles = riseCandles();
  const lastTime = candles[candles.length - 1].time;
  const result = evaluateSignal({
    candles,
    config,
    context: { ...ctxBase, now: lastTime * 1000 + 1000 }, // 1s into candle
  });
  assert.equal(result.direction, "WAIT");
  assert.match(result.reasons[0], /not yet closed/);
});

test("evaluateSignal returns WAIT when history is too short for warm-up", () => {
  const candles = [100, 101, 102].map((c, i) => candle(i * 60, c));
  const lastTime = candles[candles.length - 1].time;
  const result = evaluateSignal({
    candles,
    config,
    context: { ...ctxBase, now: (lastTime + 60) * 1000 + 1000 },
  });
  assert.equal(result.direction, "WAIT");
  assert.match(result.reasons[0], /warm-up/);
});

test("evaluateSignal emits RISE on a constructed bullish setup", () => {
  const candles = riseCandles();
  const lastTime = candles[candles.length - 1].time;
  const result = evaluateSignal({
    candles,
    config,
    context: { ...ctxBase, now: (lastTime + 60) * 1000 + 1000 },
  });
  if (result.direction !== "RISE") {
    throw new Error(
      `Expected RISE, got ${result.direction}. Reasons: ${result.reasons.join("; ")}. ` +
        `rsi=${result.rsi} emaFast=${result.emaFast} emaSlow=${result.emaSlow} close=${result.close}`
    );
  }
  assert.equal(result.direction, "RISE");
  assert.equal(result.strategyVersion, "test-v1");
  assert.equal(result.blockedBy, null);
  assert.equal(result.durationExperimental, true);
  assert.ok(result.suggestedDurationMinutes != null);
});

test("evaluateSignal emits FALL on a constructed bearish setup", () => {
  const candles = fallCandles();
  const lastTime = candles[candles.length - 1].time;
  const result = evaluateSignal({
    candles,
    config,
    context: { ...ctxBase, now: (lastTime + 60) * 1000 + 1000 },
  });
  if (result.direction !== "FALL") {
    throw new Error(
      `Expected FALL, got ${result.direction}. Reasons: ${result.reasons.join("; ")}. ` +
        `rsi=${result.rsi} emaFast=${result.emaFast} emaSlow=${result.emaSlow} close=${result.close}`
    );
  }
  assert.equal(result.direction, "FALL");
});

test("evaluateSignal blocks duplicate emission for the same candle", () => {
  const candles = riseCandles();
  const lastTime = candles[candles.length - 1].time;
  const key = dedupKeyFor("R_10", lastTime, "test-v1");
  const result = evaluateSignal({
    candles,
    config,
    context: {
      ...ctxBase,
      now: (lastTime + 60) * 1000 + 1000,
      lastSignalKey: key,
    },
  });
  assert.equal(result.direction, "WAIT");
  assert.equal(result.blockedBy, "duplicate");
});

test("evaluateSignal blocks when cooldown is active", () => {
  const candles = riseCandles();
  const lastTime = candles[candles.length - 1].time;
  const now = (lastTime + 60) * 1000 + 1000;
  const result = evaluateSignal({
    candles,
    config,
    context: {
      ...ctxBase,
      now,
      lastSignalAt: now - 1000, // 1s ago, cooldown is 60s
    },
  });
  assert.equal(result.direction, "WAIT");
  assert.equal(result.blockedBy, "cooldown");
});

test("evaluateSignal returns WAIT when data is stale", () => {
  const candles = riseCandles();
  const lastTime = candles[candles.length - 1].time;
  const now = (lastTime + 60) * 1000 + 1000;
  const result = evaluateSignal({
    candles,
    config,
    context: {
      ...ctxBase,
      now,
      lastUpdateAt: now - 60_000, // 60s old
    },
  });
  assert.equal(result.direction, "WAIT");
  assert.match(result.reasons[0], /stale/);
});

// ---- SignalTracker ----

test("SignalTracker records and returns context for a symbol", () => {
  const tracker = new SignalTracker();
  assert.deepEqual(tracker.getContext("R_10"), { lastSignalKey: undefined, lastSignalAt: undefined });

  tracker.recordEmission("R_10", 1234, "v1", 5000);
  const ctx = tracker.getContext("R_10");
  assert.equal(ctx.lastSignalKey, "R_10|1234|v1");
  assert.equal(ctx.lastSignalAt, 5000);

  // Other symbols are independent.
  assert.deepEqual(tracker.getContext("R_25"), { lastSignalKey: undefined, lastSignalAt: undefined });
});

test("SignalTracker + evaluateSignal: second evaluation of same candle is blocked", () => {
  const tracker = new SignalTracker();
  const candles = riseCandles();
  const lastTime = candles[candles.length - 1].time;
  const now = (lastTime + 60) * 1000 + 1000;

  const first = evaluateSignal({
    candles,
    config,
    context: { ...ctxBase, now, ...tracker.getContext("R_10") },
  });
  assert.equal(first.direction, "RISE");

  tracker.recordEmission("R_10", lastTime, "test-v1", now);

  const second = evaluateSignal({
    candles,
    config,
    context: { ...ctxBase, now: now + 1000, ...tracker.getContext("R_10") },
  });
  assert.equal(second.direction, "WAIT");
  assert.equal(second.blockedBy, "duplicate");
});

// ---- Item 1: clock boundary — server time supplied by caller ----

test("evaluateSignal fires at exact candle close time", () => {
  const candles = riseCandles();
  const lastTime = candles[candles.length - 1].time;
  const result = evaluateSignal({
    candles,
    config,
    context: { ...ctxBase, now: (lastTime + 60) * 1000 },
  });
  assert.equal(result.direction, "RISE");
});

test("evaluateSignal returns WAIT 1ms before candle close", () => {
  const candles = riseCandles();
  const lastTime = candles[candles.length - 1].time;
  const result = evaluateSignal({
    candles,
    config,
    context: { ...ctxBase, now: (lastTime + 60) * 1000 - 1 },
  });
  assert.equal(result.direction, "WAIT");
  assert.match(result.reasons[0], /not yet closed/);
});

test("evaluateSignal fires regardless of device clock when caller supplies server time", () => {
  // Simulate a device clock 30 s slow: Date.now() would be far behind
  // the server timestamp. The caller passes the server epoch from the
  // tick as `now` and `lastUpdateAt`, so the closure check and stale
  // check both pass.
  const candles = riseCandles();
  const lastTime = candles[candles.length - 1].time;
  const serverNow = (lastTime + 60) * 1000;
  const result = evaluateSignal({
    candles,
    config,
    context: {
      ...ctxBase,
      now: serverNow,
      lastUpdateAt: serverNow,
    },
  });
  assert.equal(result.direction, "RISE");
});
