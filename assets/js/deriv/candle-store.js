// @ts-check

import { candleStartTime } from "../utils/time.js";
import { validateOhlc } from "../utils/validation.js";

/** @typedef {import("./history.js").Candle} Candle */

const MAX_CANDLES_PER_SYMBOL = 500;

export class CandleStore {
  /** @type {Map<string, Candle[]>} */
  #candles = new Map();
  /** @type {Map<string, number>} */
  #lastUpdateAt = new Map();
  /** @type {Map<string, number>} */
  #granularity = new Map();

  /**
   * @param {string} symbol
   * @param {number} granularitySeconds
   */
  setGranularity(symbol, granularitySeconds) {
    this.#granularity.set(symbol, granularitySeconds);
  }

  /**
   * Replace a symbol's candle series with sorted, deduplicated, validated
   * history. Invalid candles are dropped.
   *
   * @param {string} symbol
   * @param {Candle[]} candles
   * @returns {Candle[]}
   */
  setHistory(symbol, candles) {
    /** @type {Map<number, Candle>} */
    const byTime = new Map();
    for (const c of candles) {
      if (!validateOhlc(c).ok) continue;
      // Later entries win on duplicate timestamps.
      byTime.set(c.time, { ...c });
    }
    const sorted = [...byTime.values()].sort((a, b) => a.time - b.time);
    const trimmed =
      sorted.length > MAX_CANDLES_PER_SYMBOL
        ? sorted.slice(-MAX_CANDLES_PER_SYMBOL)
        : sorted;
    this.#candles.set(symbol, trimmed);
    this.#lastUpdateAt.set(symbol, Date.now());
    return trimmed;
  }

  /**
   * @param {string} symbol
   * @returns {Candle[]}
   */
  getCandles(symbol) {
    return this.#candles.get(symbol) ?? [];
  }

  /**
   * @param {string} symbol
   * @returns {Candle | null}
   */
  getLatest(symbol) {
    const arr = this.#candles.get(symbol);
    if (!arr || arr.length === 0) return null;
    return arr[arr.length - 1] ?? null;
  }

  /**
   * Fold a live tick into the store. Returns the candle that was just
   * confirmed complete (if the tick rolled over to a new interval) and the
   * forming candle after the update.
   *
   * @param {string} symbol
   * @param {number} epochSeconds
   * @param {number} quote
   * @returns {{ finalized: Candle | null, current: Candle | null }}
   */
  applyTick(symbol, epochSeconds, quote) {
    const granularity = this.#granularity.get(symbol);
    if (!granularity) return { finalized: null, current: null };
    if (!Number.isFinite(epochSeconds) || !Number.isFinite(quote) || quote <= 0) {
      return { finalized: null, current: null };
    }

    const start = candleStartTime(epochSeconds, granularity);
    const arr = this.#candles.get(symbol) ?? [];
    const last = arr[arr.length - 1];

    if (!last) {
      const first = {
        time: start,
        open: quote,
        high: quote,
        low: quote,
        close: quote,
      };
      this.#candles.set(symbol, [first]);
      this.#lastUpdateAt.set(symbol, Date.now());
      return { finalized: null, current: first };
    }

    if (start < last.time) {
      // Out-of-order tick — ignore.
      return { finalized: null, current: last };
    }

    if (start === last.time) {
      const updated = {
        time: last.time,
        open: last.open,
        high: Math.max(last.high, quote),
        low: Math.min(last.low, quote),
        close: quote,
      };
      arr[arr.length - 1] = updated;
      this.#lastUpdateAt.set(symbol, Date.now());
      return { finalized: null, current: updated };
    }

    // start > last.time — finalize the previous candle, open a new one.
    const finalized = { ...last };
    const next = {
      time: start,
      open: quote,
      high: quote,
      low: quote,
      close: quote,
    };
    arr.push(next);
    if (arr.length > MAX_CANDLES_PER_SYMBOL) {
      arr.splice(0, arr.length - MAX_CANDLES_PER_SYMBOL);
    }
    this.#lastUpdateAt.set(symbol, Date.now());
    return { finalized, current: next };
  }

  /**
   * @param {string} symbol
   * @returns {number | null}
   */
  getLastUpdateAt(symbol) {
    return this.#lastUpdateAt.get(symbol) ?? null;
  }

  /**
   * @param {string} symbol
   * @param {number} [thresholdMs]
   * @returns {boolean}
   */
  isStale(symbol, thresholdMs = 5000) {
    const t = this.#lastUpdateAt.get(symbol);
    if (t == null) return true;
    return Date.now() - t > thresholdMs;
  }

  /** @param {string} symbol */
  clear(symbol) {
    this.#candles.delete(symbol);
    this.#lastUpdateAt.delete(symbol);
  }
}
