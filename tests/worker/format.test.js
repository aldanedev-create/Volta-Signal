import { test } from "node:test";
import assert from "node:assert/strict";
import { formatTelegramMessage } from "../../worker/src/format.js";

const signal = {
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
  reasons: ["EMA fast < EMA slow"],
};

test("includes asset, direction, and expiry", () => {
  const text = formatTelegramMessage(signal);
  assert.match(text, /Volatility 75 Index \(R_75\)/);
  assert.match(text, /FALL ▼/);
  assert.match(text, /Suggested expiry: 2m/);
});

test("marks expiry as experimental", () => {
  const text = formatTelegramMessage(signal);
  assert.match(text, /\(experimental\)/);
});

test("includes disclaimer", () => {
  const text = formatTelegramMessage(signal);
  assert.match(text, /not a guaranteed outcome/);
});

test("handles RISE with the ▲ marker", () => {
  const text = formatTelegramMessage({ ...signal, direction: "RISE" });
  assert.match(text, /RISE ▲/);
  assert.doesNotMatch(text, /FALL ▼/);
});

test("renders missing indicators as em-dash", () => {
  const text = formatTelegramMessage({
    ...signal,
    rsi: null,
    emaFast: null,
    emaSlow: null,
    atr: null,
  });
  assert.match(text, /RSI: —/);
  assert.match(text, /EMA fast: —/);
  assert.match(text, /EMA slow: —/);
  assert.match(text, /ATR: —/);
});

test("includes signal id and strategy version", () => {
  const text = formatTelegramMessage(signal);
  assert.match(text, /sig-abc-123/);
  assert.match(text, /v1\.0\.0/);
});

test("close time is the decision candle close, not its open", () => {
  const text = formatTelegramMessage(signal);
  // candleTime 1735000000 + 60 = 1735000060 → 2024-12-24T00:27:40.000Z
  // (whatever the exact ISO is, the important thing is that we're
  // showing start + 60, not start).
  const expected = new Date((signal.candleTime + 60) * 1000).toISOString();
  assert.match(text, new RegExp(expected.replace(".", "\\.")));
});

test("output is plain text — no HTML or Markdown tags", () => {
  const text = formatTelegramMessage(signal);
  assert.doesNotMatch(text, /<\/?[a-z][^>]*>/i);
  assert.doesNotMatch(text, /\*\*|__/);
});
