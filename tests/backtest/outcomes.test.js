import { test } from "node:test";
import assert from "node:assert/strict";
import { checkOutcome } from "../../assets/js/backtest/outcomes.js";

/** @param {number} time @param {number} close */
function c(time, close) {
  return { time, open: close, high: close, low: close, close };
}

const base = {
  id: "s1", symbol: "SYNTH", displayName: "Synthetic", direction: "RISE",
  suggestedDurationMinutes: 1, candleTime: 1735000000, generatedAt: 1735000060000,
  close: 100, rsi: 60, emaFast: 101, emaSlow: 99, atr: 0.5,
  reasons: [], strategyVersion: "test", durationExperimental: true, blockedBy: null,
};

test("RISE wins when exit close > entry close", () => {
  const r = checkOutcome(base, 0, [c(1000, 100), c(1060, 105)], 60);
  assert.equal(r.outcome, "win");
  assert.equal(r.exitIndex, 1);
});

test("RISE loses when exit close < entry close", () => {
  const r = checkOutcome(base, 0, [c(1000, 100), c(1060, 95)], 60);
  assert.equal(r.outcome, "loss");
});

test("FALL wins when exit close < entry close", () => {
  const r = checkOutcome({ ...base, direction: "FALL" }, 0, [c(1000, 100), c(1060, 95)], 60);
  assert.equal(r.outcome, "win");
});

test("tie when exit close equals entry close", () => {
  const r = checkOutcome(base, 0, [c(1000, 100), c(1060, 100)], 60);
  assert.equal(r.outcome, "tie");
});

test("unknown when not enough candles after decision", () => {
  const r = checkOutcome(base, 0, [c(1000, 100)], 60);
  assert.equal(r.outcome, "unknown");
});

test("2-minute duration looks 2 candles ahead for 1-min candles", () => {
  const r = checkOutcome({ ...base, suggestedDurationMinutes: 2 }, 0,
    [c(1000, 100), c(1060, 99), c(1120, 105)], 60);
  assert.equal(r.outcome, "win");
  assert.equal(r.exitIndex, 2);
});

test("null duration → unknown", () => {
  const r = checkOutcome({ ...base, suggestedDurationMinutes: null }, 0,
    [c(1000, 100), c(1060, 105)], 60);
  assert.equal(r.outcome, "unknown");
});
