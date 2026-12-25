// @ts-check

/**
 * Floor a Unix-seconds timestamp to the start of its candle interval.
 * @param {number} epochSeconds
 * @param {number} granularitySeconds
 * @returns {number}
 */
export function candleStartTime(epochSeconds, granularitySeconds) {
  if (!Number.isFinite(epochSeconds)) throw new Error("epochSeconds must be finite");
  if (!Number.isFinite(granularitySeconds) || granularitySeconds <= 0) {
    throw new Error("granularitySeconds must be a positive finite number");
  }
  return Math.floor(epochSeconds / granularitySeconds) * granularitySeconds;
}

/**
 * @param {number | null | undefined} lastUpdateAt epoch ms
 * @param {number} [thresholdMs]
 * @returns {boolean}
 */
export function isStale(lastUpdateAt, thresholdMs = 5000) {
  if (lastUpdateAt == null) return true;
  return Date.now() - lastUpdateAt > thresholdMs;
}
