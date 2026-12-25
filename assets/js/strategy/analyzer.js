// @ts-check

import { ema } from "../indicators/ema.js";
import { rsi } from "../indicators/rsi.js";
import { atr } from "../indicators/atr.js";
import { validateOhlc } from "../utils/validation.js";

/** @typedef {import("../deriv/history.js").Candle} Candle */
/** @typedef {import("./signal-types.js").AnalysisResult} AnalysisResult */
/** @typedef {import("./signal-types.js").SignalStrategyConfig} SignalStrategyConfig */

/**
 * Minimum candles required so every indicator has a value at the last index.
 *
 * @param {Pick<SignalStrategyConfig, "emaSlowPeriod" | "rsiPeriod" | "atrPeriod">} config
 * @returns {number}
 */
export function minimumCandles(config) {
  return Math.max(config.emaSlowPeriod, config.rsiPeriod + 1, config.atrPeriod);
}

/**
 * Compute the latest indicator snapshot from a candle array.
 *
 * @param {Candle[]} candles
 * @param {SignalStrategyConfig} config
 * @returns {AnalysisResult}
 */
export function analyze(candles, config) {
  const minLen = minimumCandles(config);
  if (!Array.isArray(candles) || candles.length === 0) {
    return { ready: false, reason: "no candles" };
  }
  if (candles.length < minLen) {
    return {
      ready: false,
      reason: `warm-up: need ${minLen} candles, have ${candles.length}`,
    };
  }

  const lastCandle = candles[candles.length - 1];
  const ohlcCheck = validateOhlc(lastCandle);
  if (!ohlcCheck.ok) {
    return { ready: false, reason: "invalid last candle" };
  }

  const closes = candles.map((c) => c.close);
  const emaFastSeries = ema(closes, config.emaFastPeriod);
  const emaSlowSeries = ema(closes, config.emaSlowPeriod);
  const rsiSeries = rsi(closes, config.rsiPeriod);
  const atrSeries = atr(candles, config.atrPeriod);

  const last = candles.length - 1;
  const emaFast = emaFastSeries[last];
  const emaSlow = emaSlowSeries[last];
  const rsiVal = rsiSeries[last];
  const atrVal = atrSeries[last];
  const close = lastCandle.close;

  if (
    emaFast == null ||
    emaSlow == null ||
    rsiVal == null ||
    atrVal == null ||
    !Number.isFinite(emaFast) ||
    !Number.isFinite(emaSlow) ||
    !Number.isFinite(rsiVal) ||
    !Number.isFinite(atrVal) ||
    !Number.isFinite(close) ||
    close <= 0
  ) {
    return { ready: false, reason: "indicator warm-up incomplete" };
  }

  const atrNormalized = atrVal / close;

  return {
    ready: true,
    snapshot: {
      close,
      candleTime: lastCandle.time,
      emaFast,
      emaSlow,
      rsi: rsiVal,
      atr: atrVal,
      atrNormalized,
    },
  };
}
