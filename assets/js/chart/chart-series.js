// @ts-check

/** @typedef {import("../deriv/history.js").Candle} Candle */

/**
 * Convert internal Candles to Lightweight Charts candlestick data.
 * `time` is Unix seconds — Lightweight Charts treats numeric `time` as a
 * UTC timestamp directly.
 *
 * @param {Candle[]} candles
 * @returns {{ time: number, open: number, high: number, low: number, close: number }[]}
 */
export function toCandleData(candles) {
  const out = [];
  for (const c of candles) {
    if (!Number.isFinite(c.time)) continue;
    if (
      !Number.isFinite(c.open) ||
      !Number.isFinite(c.high) ||
      !Number.isFinite(c.low) ||
      !Number.isFinite(c.close)
    ) {
      continue;
    }
    out.push({
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    });
  }
  return out;
}

/**
 * Convert an aligned indicator series to Lightweight Charts line data.
 * Nulls are skipped — the line simply starts once warm-up completes.
 *
 * @param {Candle[]} candles
 * @param {(number | null)[]} values
 * @returns {{ time: number, value: number }[]}
 */
export function toLineData(candles, values) {
  const out = [];
  const n = Math.min(candles.length, values.length);
  for (let i = 0; i < n; i++) {
    const v = values[i];
    if (v == null || !Number.isFinite(v)) continue;
    if (!Number.isFinite(candles[i].time)) continue;
    out.push({ time: candles[i].time, value: v });
  }
  return out;
}
