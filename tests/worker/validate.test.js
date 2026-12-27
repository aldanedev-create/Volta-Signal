import { test } from "node:test";
import assert from "node:assert/strict";
import { validateSignal } from "../../worker/src/validate.js";

const good = {
  id: "sig-abc-123",
  symbol: "R_75",
  displayName: "Volatility 75 Index",
  direction: "FALL",
  suggestedDurationMinutes: 2,
  candleTime: 1735000000,
  generatedAt: 1735000060000,
  close: 40663.6478,
  rsi: 37.52,
  emaFast: 40705.92,
  emaSlow: 40740.68,
  atr: 59.42,
  strategyVersion: "v1.0.0",
  reasons: ["EMA fast < EMA slow", "close < EMA fast", "RSI in FALL band"],
};

test("validates a well-formed signal", () => {
  const r = validateSignal(good);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value.symbol, "R_75");
    assert.equal(r.value.direction, "FALL");
  }
});

test("rejects non-object bodies", () => {
  assert.equal(validateSignal(null).ok, false);
  assert.equal(validateSignal("string").ok, false);
  assert.equal(validateSignal([]).ok, false);
});

test("rejects WAIT direction — only RISE/FALL are notifiable", () => {
  const r = validateSignal({ ...good, direction: "WAIT" });
  assert.equal(r.ok, false);
});

test("rejects unknown direction", () => {
  const r = validateSignal({ ...good, direction: "BUY" });
  assert.equal(r.ok, false);
});

test("rejects out-of-range duration", () => {
  assert.equal(validateSignal({ ...good, suggestedDurationMinutes: 0 }).ok, false);
  assert.equal(validateSignal({ ...good, suggestedDurationMinutes: 6 }).ok, false);
  assert.equal(validateSignal({ ...good, suggestedDurationMinutes: 1.5 }).ok, false);
});

test("rejects NaN / Infinity in numeric fields", () => {
  assert.equal(validateSignal({ ...good, close: NaN }).ok, false);
  assert.equal(validateSignal({ ...good, close: Infinity }).ok, false);
  assert.equal(validateSignal({ ...good, rsi: NaN }).ok, false);
});

test("accepts null for optional numeric indicators", () => {
  const r = validateSignal({ ...good, rsi: null, emaFast: null, emaSlow: null, atr: null });
  assert.equal(r.ok, true);
});

test("rejects missing required fields", () => {
  for (const key of ["id", "symbol", "displayName", "direction", "candleTime", "close", "strategyVersion"]) {
    const copy = { ...good };
    delete copy[key];
    assert.equal(validateSignal(copy).ok, false, `missing ${key} should fail`);
  }
});

test("rejects overlong strings", () => {
  assert.equal(validateSignal({ ...good, id: "x".repeat(200) }).ok, false);
  assert.equal(validateSignal({ ...good, symbol: "x".repeat(50) }).ok, false);
  assert.equal(validateSignal({ ...good, displayName: "x".repeat(100) }).ok, false);
});

test("rejects non-array or overlong reasons", () => {
  assert.equal(validateSignal({ ...good, reasons: "not-array" }).ok, false);
  assert.equal(validateSignal({ ...good, reasons: [1, 2, 3] }).ok, false);
  assert.equal(validateSignal({ ...good, reasons: ["x".repeat(300)] }).ok, false);
  assert.equal(validateSignal({ ...good, reasons: Array(11).fill("ok") }).ok, false);
});

test("ignores unknown extra fields (e.g. chat_id from a malicious caller)", () => {
  // Even if a browser sends chat_id / method, validateSignal drops them.
  const r = validateSignal({ ...good, chat_id: "-100999999", method: "sendDocument" });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(/** @type {any} */ (r.value).chat_id, undefined);
    assert.equal(/** @type {any} */ (r.value).method, undefined);
  }
});
