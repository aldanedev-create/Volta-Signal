// @ts-check

/** @typedef {import("../deriv/history.js").Candle} Candle */
/** @typedef {import("../strategy/signal-types.js").Signal} Signal */

/**
 * @typedef {"win" | "loss" | "tie" | "unknown"} Outcome
 *
 * @typedef {Object} OutcomeResult
 * @property {Outcome} outcome
 * @property {number | null} entryPrice
 * @property {number | null} exitPrice
 * @property {number | null} exitIndex
 */

/**
 * Check a single signal's outcome.
 *
 * Semantics (documented, matches Deriv's Rise/Fall contract payoff):
 *   entry = close of the decision candle
 *   exit  = close of the candle N intervals later, where N = suggested
 *           duration in minutes (assuming 1-min candles; for other
 *           granularities the count is scaled accordingly)
 *   RISE wins if exit > entry
 *   FALL wins if exit < entry
 *   exit == entry → tie
 *   not enough future candles → unknown
 *
 * @param {Signal} signal
 * @param {number} decisionIndex
 * @param {Candle[]} candles
 * @param {number} granularitySeconds
 * @returns {OutcomeResult}
 */
export function checkOutcome(signal, decisionIndex, candles, granularitySeconds) {
  if (signal.suggestedDurationMinutes == null) {
    return { outcome: "unknown", entryPrice: null, exitPrice: null, exitIndex: null };
  }
  const durationCandles = Math.round(
    (signal.suggestedDurationMinutes * 60) / granularitySeconds
  );
  const exitIndex = decisionIndex + durationCandles;
  if (exitIndex >= candles.length) {
    return { outcome: "unknown", entryPrice: null, exitPrice: null, exitIndex: null };
  }
  const entry = candles[decisionIndex].close;
  const exit = candles[exitIndex].close;
  if (exit === entry) {
    return { outcome: "tie", entryPrice: entry, exitPrice: exit, exitIndex };
  }
  const win =
    (signal.direction === "RISE" && exit > entry) ||
    (signal.direction === "FALL" && exit < entry);
  return {
    outcome: win ? "win" : "loss",
    entryPrice: entry,
    exitPrice: exit,
    exitIndex,
  };
}
