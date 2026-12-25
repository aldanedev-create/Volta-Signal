// @ts-check

/** @typedef {import("../deriv/history.js").Candle} Candle */

/**
 * Average True Range (Wilder smoothing, period N). Returns an array aligned
 * with `candles`; positions before index `period - 1` are null.
 *
 * True Range:
 *   - first candle: high - low
 *   - later candles: max(high - low, |high - prevClose|, |low - prevClose|)
 *
 * Seed: SMA of the first `period` TRs placed at index `period - 1`, then
 * Wilder smoothing: ATR_today = (ATR_prev * (period - 1) + TR_today) / period.
 *
 * @param {Candle[]} candles
 * @param {number} period
 * @returns {(number | null)[]}
 */
export function atr(candles, period) {
  if (!Number.isInteger(period) || period <= 0) {
    throw new Error("period must be a positive integer");
  }
  /** @type {(number | null)[]} */
  const out = new Array(candles.length).fill(null);
  if (candles.length < period) return out;

  /** @type {number[]} */
  const tr = new Array(candles.length);
  tr[0] = candles[0].high - candles[0].low;
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    tr[i] = Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose)
    );
  }

  let seedSum = 0;
  for (let i = 0; i < period; i++) seedSum += tr[i];
  let prev = seedSum / period;
  out[period - 1] = prev;

  for (let i = period; i < candles.length; i++) {
    prev = (prev * (period - 1) + tr[i]) / period;
    out[i] = prev;
  }
  return out;
}

/**
 * Convenience wrapper: latest ATR value, or null if not enough history.
 *
 * @param {Candle[]} candles
 * @param {number} period
 * @returns {number | null}
 */
export function latestAtr(candles, period) {
  const arr = atr(candles, period);
  return arr.length === 0 ? null : arr[arr.length - 1] ?? null;
}
