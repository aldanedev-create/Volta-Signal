// @ts-check

import { analyze } from "./analyzer.js";
import { checkVolatility, checkCooldown, checkStale } from "./filters.js";
import { suggestDuration } from "./duration.js";
import { generateSignalId } from "../utils/ids.js";

/** @typedef {import("../deriv/history.js").Candle} Candle */
/** @typedef {import("./signal-types.js").Signal} Signal */
/** @typedef {import("./signal-types.js").SignalStrategyConfig} SignalStrategyConfig */
/** @typedef {import("./signal-types.js").EvaluationContext} EvaluationContext */
/** @typedef {import("./signal-types.js").IndicatorSnapshot} IndicatorSnapshot */
/** @typedef {import("./signal-types.js").RuleResult} RuleResult */

/**
 * Rule evaluation: given a snapshot, decide RISE / FALL / WAIT.
 * Pure — no state, no I/O.
 *
 * @param {IndicatorSnapshot} snapshot
 * @param {SignalStrategyConfig} config
 * @returns {RuleResult}
 */
export function evaluateRules(snapshot, config) {
  const { close, emaFast, emaSlow, rsi: rsiVal } = snapshot;

  const emaBullish = emaFast > emaSlow;
  const emaBearish = emaFast < emaSlow;
  const closeAboveFast = close > emaFast;
  const closeBelowFast = close < emaFast;

  const rsiInRiseBand =
    rsiVal > config.rsiMomentumThresholdRise &&
    rsiVal < config.rsiOverboughtThreshold;
  const rsiInFallBand =
    rsiVal < config.rsiMomentumThresholdFall &&
    rsiVal > config.rsiOversoldThreshold;

  if (emaBullish && closeAboveFast && rsiInRiseBand) {
    return {
      direction: "RISE",
      reasons: [
        `EMA(${config.emaFastPeriod}) ${emaFast.toFixed(5)} > EMA(${config.emaSlowPeriod}) ${emaSlow.toFixed(5)}`,
        `close ${close.toFixed(5)} > EMA(${config.emaFastPeriod})`,
        `RSI(${config.rsiPeriod}) ${rsiVal.toFixed(2)} in (${config.rsiMomentumThresholdRise}, ${config.rsiOverboughtThreshold})`,
      ],
    };
  }

  if (emaBearish && closeBelowFast && rsiInFallBand) {
    return {
      direction: "FALL",
      reasons: [
        `EMA(${config.emaFastPeriod}) ${emaFast.toFixed(5)} < EMA(${config.emaSlowPeriod}) ${emaSlow.toFixed(5)}`,
        `close ${close.toFixed(5)} < EMA(${config.emaFastPeriod})`,
        `RSI(${config.rsiPeriod}) ${rsiVal.toFixed(2)} in (${config.rsiOversoldThreshold}, ${config.rsiMomentumThresholdFall})`,
      ],
    };
  }

  /** @type {string[]} */
  const reasons = [];
  if (!emaBullish && !emaBearish) {
    reasons.push("EMA fast equals EMA slow (flat)");
  } else if (emaBullish) {
    if (!closeAboveFast) reasons.push("close not above fast EMA despite bullish trend");
    if (!rsiInRiseBand) {
      reasons.push(
        `RSI ${rsiVal.toFixed(2)} not in RISE band (${config.rsiMomentumThresholdRise}, ${config.rsiOverboughtThreshold})`
      );
    }
  } else {
    // emaBearish
    if (!closeBelowFast) reasons.push("close not below fast EMA despite bearish trend");
    if (!rsiInFallBand) {
      reasons.push(
        `RSI ${rsiVal.toFixed(2)} not in FALL band (${config.rsiOversoldThreshold}, ${config.rsiMomentumThresholdFall})`
      );
    }
  }
  if (reasons.length === 0) reasons.push("no signal conditions met");

  return { direction: "WAIT", reasons };
}

/**
 * Evaluate a completed candle and return a Signal.
 *
 * Purity contract: this function takes everything it needs via `input`,
 * does not read or write any external state, and returns a fresh Signal.
 * Dedup and cooldown are enforced by inspecting `context.lastSignalKey`
 * and `context.lastSignalAt` — the caller (via SignalTracker) is
 * responsible for keeping those fields current.
 *
 * @param {Object} input
 * @param {Candle[]} input.candles
 * @param {SignalStrategyConfig} input.config
 * @param {EvaluationContext} input.context
 * @returns {Signal}
 */
export function evaluateSignal(input) {
  const { candles, config, context } = input;

  const lastCandle =
    Array.isArray(candles) && candles.length > 0
      ? candles[candles.length - 1]
      : null;

  /** @type {Signal} */
  const base = {
    id: generateSignalId(),
    symbol: context.symbol,
    displayName: context.displayName,
    direction: "WAIT",
    suggestedDurationMinutes: null,
    candleTime: lastCandle ? lastCandle.time : 0,
    generatedAt: context.now,
    close: lastCandle ? lastCandle.close : 0,
    rsi: null,
    emaFast: null,
    emaSlow: null,
    atr: null,
    reasons: [],
    strategyVersion: context.strategyVersion,
    durationExperimental: false,
    blockedBy: null,
  };

  if (!lastCandle) {
    return { ...base, reasons: ["no candles"] };
  }

  // Candle must be closed: interval [time, time + granularity) has ended.
  const closeTimeMs = (lastCandle.time + config.candleGranularity) * 1000;
  if (context.now < closeTimeMs) {
    return { ...base, reasons: ["candle not yet closed"] };
  }

  // Stale data check (optional — only if the caller supplied a timestamp).
  const stale = checkStale(
    context.lastUpdateAt,
    context.now,
    config.staleDataThresholdMs
  );
  if (!stale.ok) {
    return { ...base, reasons: [stale.reason] };
  }

  // Indicator warm-up.
  const analysis = analyze(candles, config);
  if (!analysis.ready) {
    return { ...base, reasons: [analysis.reason] };
  }
  const snap = analysis.snapshot;
  base.rsi = snap.rsi;
  base.emaFast = snap.emaFast;
  base.emaSlow = snap.emaSlow;
  base.atr = snap.atr;

  // Volatility band.
  const vol = checkVolatility(snap.atrNormalized, config);
  if (!vol.ok) {
    return { ...base, reasons: [vol.reason] };
  }

  // Rules.
  const candidate = evaluateRules(snap, config);
  if (candidate.direction === "WAIT") {
    return { ...base, reasons: candidate.reasons };
  }

  // Dedup: one emission per (symbol, candleTime, strategyVersion).
  const dedupKey = `${context.symbol}|${lastCandle.time}|${context.strategyVersion}`;
  if (context.lastSignalKey === dedupKey) {
    return {
      ...base,
      reasons: [...candidate.reasons, "duplicate: signal already emitted for this candle"],
      blockedBy: "duplicate",
    };
  }

  // Cooldown.
  const cooldown = checkCooldown(
    context.lastSignalAt,
    context.now,
    config.cooldownSeconds * 1000
  );
  if (!cooldown.ok) {
    return {
      ...base,
      reasons: [...candidate.reasons, cooldown.reason],
      blockedBy: "cooldown",
    };
  }

  // Emit.
  const duration = suggestDuration(snap, config);
  return {
    ...base,
    direction: candidate.direction,
    reasons: candidate.reasons,
    suggestedDurationMinutes: duration.minutes,
    durationExperimental: duration.experimental,
  };
}

/**
 * Convenience dedup key for a signal that was just emitted.
 * @param {string} symbol
 * @param {number} candleTime
 * @param {string} strategyVersion
 * @returns {string}
 */
export function dedupKeyFor(symbol, candleTime, strategyVersion) {
  return `${symbol}|${candleTime}|${strategyVersion}`;
}

/**
 * Tracks per-symbol dedup key and cooldown timestamp across evaluations.
 * Callers: after emitting a RISE/FALL signal, call `recordEmission(...)`.
 */
export class SignalTracker {
  /** @type {Map<string, string>} */
  #lastKey = new Map();
  /** @type {Map<string, number>} */
  #lastAt = new Map();

  /**
   * @param {string} symbol
   * @returns {{ lastSignalKey?: string, lastSignalAt?: number }}
   */
  getContext(symbol) {
    return {
      lastSignalKey: this.#lastKey.get(symbol),
      lastSignalAt: this.#lastAt.get(symbol),
    };
  }

  /**
   * @param {string} symbol
   * @param {number} candleTime
   * @param {string} strategyVersion
   * @param {number} at Unix ms.
   */
  recordEmission(symbol, candleTime, strategyVersion, at) {
    this.#lastKey.set(symbol, dedupKeyFor(symbol, candleTime, strategyVersion));
    this.#lastAt.set(symbol, at);
  }

  /** @param {string} symbol */
  clear(symbol) {
    this.#lastKey.delete(symbol);
    this.#lastAt.delete(symbol);
  }

  clearAll() {
    this.#lastKey.clear();
    this.#lastAt.clear();
  }
}
