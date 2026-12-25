// @ts-check

/** @typedef {import("./signal-types.js").IndicatorSnapshot} IndicatorSnapshot */
/** @typedef {import("./signal-types.js").SignalStrategyConfig} SignalStrategyConfig */

/**
 * @typedef {Object} DurationSuggestion
 * @property {1 | 2 | 3 | 4 | 5} minutes
 * @property {boolean} experimental
 * @property {string} rationale
 */

/**
 * Suggest an expiry duration based on indicator strength.
 *
 * ⚠️ This is an UNTESTED heuristic. The docs explicitly warn against
 * mapping "confidence" to a longer expiry without evidence. Treat the
 * returned `minutes` as a placeholder until Stage 7 backtesting produces
 * per-asset / per-duration evidence.
 *
 * Heuristic (symmetric for RISE and FALL):
 *   |RSI - 50| >= 25 → 3 minutes
 *   |RSI - 50| >= 15 → 2 minutes
 *   otherwise        → 1 minute
 *
 * @param {IndicatorSnapshot} snapshot
 * @param {SignalStrategyConfig} _config reserved for future tuning
 * @returns {DurationSuggestion}
 */
export function suggestDuration(snapshot, _config) {
  const strength = Math.abs(snapshot.rsi - 50);
  /** @type {1 | 2 | 3} */
  let minutes = 1;
  if (strength >= 25) minutes = 3;
  else if (strength >= 15) minutes = 2;
  return {
    minutes,
    experimental: true,
    rationale: `|RSI - 50| = ${strength.toFixed(2)} → ${minutes} minute(s) (experimental)`,
  };
}
