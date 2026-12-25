// @ts-check

/**
 * Exponential moving average (period N), seeded with the SMA of the first
 * `period` closes. Returns an array aligned with `closes`; positions before
 * the seed (indices < period-1) are null.
 *
 * @param {number[]} closes
 * @param {number} period
 * @returns {(number | null)[]}
 */
export function ema(closes, period) {
  if (!Number.isInteger(period) || period <= 0) {
    throw new Error("period must be a positive integer");
  }
  /** @type {(number | null)[]} */
  const out = new Array(closes.length).fill(null);
  if (closes.length < period) return out;

  let seedSum = 0;
  for (let i = 0; i < period; i++) seedSum += closes[i];
  let prev = seedSum / period;
  out[period - 1] = prev;

  const alpha = 2 / (period + 1);
  for (let i = period; i < closes.length; i++) {
    prev = closes[i] * alpha + prev * (1 - alpha);
    out[i] = prev;
  }
  return out;
}

/**
 * Convenience wrapper: latest EMA value, or null if not enough history.
 *
 * @param {number[]} closes
 * @param {number} period
 * @returns {number | null}
 */
export function latestEma(closes, period) {
  const arr = ema(closes, period);
  return arr.length === 0 ? null : arr[arr.length - 1] ?? null;
}
