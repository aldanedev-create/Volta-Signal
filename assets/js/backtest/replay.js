// @ts-check

import { evaluateSignal, SignalTracker } from "../strategy/signal-engine.js";

/** @typedef {import("../deriv/history.js").Candle} Candle */
/** @typedef {import("../strategy/signal-types.js").Signal} Signal */
/** @typedef {import("../strategy/signal-types.js").SignalStrategyConfig} SignalStrategyConfig */

/**
 * @typedef {Object} ReplayedSignal
 * @property {Signal} signal
 * @property {number} decisionIndex Index of the decision candle in `candles`.
 */

/**
 * Replay a candle series through the signal engine, collecting every
 * emitted RISE/FALL.
 *
 * The loop mirrors what the live app does:
 * - Feed candles[0..i] (inclusive) to the engine for decision candle i.
 * - Treat "now" as exactly candle i's close time.
 * - Call tracker.recordEmission when a signal fires (dedup + cooldown).
 *
 * @param {Object} input
 * @param {Candle[]} input.candles
 * @param {SignalStrategyConfig} input.config
 * @param {string} [input.symbol]
 * @param {string} [input.displayName]
 * @param {string} [input.strategyVersion]
 * @returns {ReplayedSignal[]}
 */
export function replay({
  candles,
  config,
  symbol = "SYNTH",
  displayName = "Synthetic",
  strategyVersion = "backtest",
}) {
  if (!Array.isArray(candles) || candles.length === 0) return [];
  const tracker = new SignalTracker();
  /** @type {ReplayedSignal[]} */
  const emitted = [];

  for (let i = 0; i < candles.length; i++) {
    const decision = candles[i];
    const decisionCloseMs = (decision.time + config.candleGranularity) * 1000;

    const signal = evaluateSignal({
      candles: candles.slice(0, i + 1),
      config,
      context: {
        symbol,
        displayName,
        strategyVersion,
        now: decisionCloseMs,
        lastUpdateAt: decisionCloseMs,
        ...tracker.getContext(symbol),
      },
    });

    if (signal.direction === "RISE" || signal.direction === "FALL") {
      tracker.recordEmission(
        symbol,
        signal.candleTime,
        strategyVersion,
        signal.generatedAt
      );
      emitted.push({ signal, decisionIndex: i });
    }
  }

  return emitted;
}
