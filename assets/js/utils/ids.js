// @ts-check

let counter = 0;

/**
 * Monotonic request id, fits in a JSON number, safe for correlation.
 * @returns {number}
 */
export function nextReqId() {
  counter += 1;
  return counter;
}

/**
 * Stable-ish identifier for signal records.
 * @returns {string}
 */
export function generateSignalId() {
  return `sig-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
