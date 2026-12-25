// @ts-check

/**
 * @param {unknown} v
 * @returns {boolean}
 */
export function isFiniteNumber(v) {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * @param {unknown} v
 * @returns {boolean}
 */
export function isPositiveNumber(v) {
  return isFiniteNumber(v) && /** @type {number} */ (v) > 0;
}

/**
 * @typedef {{ ok: true } | { ok: false; errors: string[] }} OhlcCheck
 */

/**
 * Validate a normalized candle: finite numbers, positive prices, and a
 * coherent OHLC bar.
 * @param {unknown} c
 * @returns {OhlcCheck}
 */
export function validateOhlc(c) {
  if (!c || typeof c !== "object") {
    return { ok: false, errors: ["not an object"] };
  }
  const x = /** @type {Record<string, unknown>} */ (c);
  /** @type {string[]} */
  const errors = [];

  const time = x.time;
  const open = x.open;
  const high = x.high;
  const low = x.low;
  const close = x.close;

  if (!isFiniteNumber(time) || /** @type {number} */ (time) <= 0) {
    errors.push("invalid time");
  }
  if (!isFiniteNumber(open)) errors.push("invalid open");
  if (!isFiniteNumber(high)) errors.push("invalid high");
  if (!isFiniteNumber(low)) errors.push("invalid low");
  if (!isFiniteNumber(close)) errors.push("invalid close");

  if (errors.length > 0) return { ok: false, errors };

  const o = /** @type {number} */ (open);
  const h = /** @type {number} */ (high);
  const l = /** @type {number} */ (low);
  const cl = /** @type {number} */ (close);

  if (o <= 0 || h <= 0 || l <= 0 || cl <= 0) errors.push("non-positive price");
  if (h < l) errors.push("high < low");
  if (h < o) errors.push("high < open");
  if (h < cl) errors.push("high < close");
  if (l > o) errors.push("low > open");
  if (l > cl) errors.push("low > close");

  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}
