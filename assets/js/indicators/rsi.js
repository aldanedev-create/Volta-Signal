// @ts-check

/**
 * Wilder's Relative Strength Index (period N). Returns an array aligned with
 * `closes`; positions before index `period` are null (needs `period + 1`
 * closes to produce `period` price changes for the seed average).
 *
 * Edge cases:
 *   - both avgGain and avgLoss are 0 → 50 (flat market, neutral)
 *   - avgLoss is 0                  → 100
 *   - avgGain is 0                  → 0
 *
 * @param {number[]} closes
 * @param {number} period
 * @returns {(number | null)[]}
 */
export function rsi(closes, period) {
  if (!Number.isInteger(period) || period <= 0) {
    throw new Error("period must be a positive integer");
  }
  /** @type {(number | null)[]} */
  const out = new Array(closes.length).fill(null);
  if (closes.length < period + 1) return out;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const change = closes[i] - closes[i - 1];
    if (change > 0) gainSum += change;
    else lossSum += -change;
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = computeRsi(avgGain, avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1];
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? -change : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = computeRsi(avgGain, avgLoss);
  }
  return out;
}

/**
 * @param {number} avgGain
 * @param {number} avgLoss
 * @returns {number}
 */
function computeRsi(avgGain, avgLoss) {
  if (avgGain === 0 && avgLoss === 0) return 50;
  if (avgLoss === 0) return 100;
  if (avgGain === 0) return 0;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

/**
 * Convenience wrapper: latest RSI value, or null if not enough history.
 *
 * @param {number[]} closes
 * @param {number} period
 * @returns {number | null}
 */
export function latestRsi(closes, period) {
  const arr = rsi(closes, period);
  return arr.length === 0 ? null : arr[arr.length - 1] ?? null;
}
