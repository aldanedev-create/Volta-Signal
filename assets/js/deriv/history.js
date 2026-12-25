// @ts-check

import { buildCandlesHistoryRequest } from "./requests.js";
import { validateOhlc } from "../utils/validation.js";

/** @typedef {import("./connection.js").DerivConnection} DerivConnection */

/**
 * @typedef {Object} Candle
 * @property {number} time Unix seconds — start of the candle interval.
 * @property {number} open
 * @property {number} high
 * @property {number} low
 * @property {number} close
 */

/**
 * Fetch historical candles and normalize Deriv's epoch-keyed response into
 * the internal Candle shape. Invalid candles are skipped.
 *
 * @param {DerivConnection} client
 * @param {string} symbol
 * @param {number} granularity
 * @param {number} count
 * @returns {Promise<Candle[]>}
 */
export async function requestCandles(client, symbol, granularity, count) {
  const response = await client.request(
    buildCandlesHistoryRequest(symbol, granularity, count)
  );
  const raw = response.candles;
  if (!Array.isArray(raw)) {
    throw new Error("candles missing in response");
  }
  /** @type {Candle[]} */
  const out = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = /** @type {Record<string, unknown>} */ (item);
    const cand = {
      time: Number(o.epoch),
      open: Number(o.open),
      high: Number(o.high),
      low: Number(o.low),
      close: Number(o.close),
    };
    if (!validateOhlc(cand).ok) continue;
    out.push(cand);
  }
  return out;
}
