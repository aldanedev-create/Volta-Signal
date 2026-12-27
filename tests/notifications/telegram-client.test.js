import { test } from "node:test";
import assert from "node:assert/strict";
import { notifyTelegram } from "../../assets/js/notifications/telegram-client.js";

/** @type {any} */
const sampleSignal = {
  id: "sig-1",
  symbol: "R_75",
  displayName: "Volatility 75 Index",
  direction: "FALL",
  suggestedDurationMinutes: 2,
  candleTime: 1735000000,
  generatedAt: 1735000060000,
  close: 40663.65,
  rsi: 37.5,
  emaFast: 40705.9,
  emaSlow: 40740.7,
  atr: 59.4,
  reasons: ["EMA fast < EMA slow"],
  strategyVersion: "v1.0.0",
  durationExperimental: true,
  blockedBy: null,
  deliveryStatus: "pending",
};

/**
 * @param {number} status
 * @param {unknown} body
 * @returns {any}
 */
function mockFetch(status, body) {
  return async () =>
    new Response(typeof body === "string" ? body : JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
}

test("notifyTelegram returns ok on 200", async () => {
  const result = await notifyTelegram("https://example.invalid/signal", sampleSignal, {
    fetch: mockFetch(200, { ok: true }),
  });
  assert.equal(result.ok, true);
});

test("notifyTelegram returns failed with status on 400", async () => {
  const result = await notifyTelegram("https://example.invalid/signal", sampleSignal, {
    fetch: mockFetch(400, { error: "invalid payload" }),
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 400);
    assert.match(result.error, /invalid payload/);
  }
});

test("notifyTelegram returns failed on 500 with non-JSON body", async () => {
  const result = await notifyTelegram("https://example.invalid/signal", sampleSignal, {
    fetch: mockFetch(500, "internal error"),
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /HTTP 500/);
});

test("notifyTelegram returns failed on network error without throwing", async () => {
  const result = await notifyTelegram("https://example.invalid/signal", sampleSignal, {
    fetch: /** @type {any} */ (async () => {
      throw new Error("network down");
    }),
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /network/);
});

test("notifyTelegram returns failed when endpoint is empty", async () => {
  const result = await notifyTelegram("", sampleSignal);
  assert.equal(result.ok, false);
});

test("notifyTelegram aborts on timeout", async () => {
  const result = await notifyTelegram("https://example.invalid/signal", sampleSignal, {
    timeoutMs: 20,
    fetch: /** @type {any} */ (
      (/** @type {string} */ _url, /** @type {RequestInit} */ init) =>
        new Promise((_, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const err = new Error("aborted");
            err.name = "AbortError";
            reject(err);
          });
        })
    ),
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error, "timeout");
});
