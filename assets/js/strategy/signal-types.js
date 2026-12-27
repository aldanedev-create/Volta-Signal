// @ts-check

/**
 * @typedef {"RISE" | "FALL" | "WAIT"} SignalDirection
 *
 * @typedef {"duplicate" | "cooldown"} SignalBlockReason
 *
 * @typedef {"pending" | "sent" | "failed" | "not-configured"} DeliveryStatus
 *
 * @typedef {Object} Signal
 * @property {string} id
 * @property {string} symbol
 * @property {string} displayName
 * @property {SignalDirection} direction
 * @property {number | null} suggestedDurationMinutes
 * @property {number} candleTime Unix seconds — start of the decision candle.
 * @property {number} generatedAt Unix ms — when the evaluation ran.
 * @property {number} close
 * @property {number | null} rsi
 * @property {number | null} emaFast
 * @property {number | null} emaSlow
 * @property {number | null} atr
 * @property {string[]} reasons
 * @property {string} strategyVersion
 * @property {boolean} durationExperimental
 * @property {SignalBlockReason | null} blockedBy
 * @property {DeliveryStatus} [deliveryStatus] Set by the notification pipeline.
 * @property {number} [pipSize] Decimal precision hint copied from the asset.
 *
 * @typedef {Object} IndicatorSnapshot
 * @property {number} close
 * @property {number} candleTime Unix seconds.
 * @property {number} emaFast
 * @property {number} emaSlow
 * @property {number} rsi
 * @property {number} atr
 * @property {number} atrNormalized atr / close.
 *
 * @typedef {Object} SignalStrategyConfig
 * @property {number} candleGranularity Seconds per candle.
 * @property {number} emaFastPeriod
 * @property {number} emaSlowPeriod
 * @property {number} rsiPeriod
 * @property {number} atrPeriod
 * @property {number} rsiMomentumThresholdRise
 * @property {number} rsiMomentumThresholdFall
 * @property {number} rsiOverboughtThreshold
 * @property {number} rsiOversoldThreshold
 * @property {number} atrMinNormalized
 * @property {number} atrMaxNormalized
 * @property {number} cooldownSeconds
 * @property {number} staleDataThresholdMs
 *
 * @typedef {Object} EvaluationContext
 * @property {string} symbol
 * @property {string} displayName
 * @property {string} strategyVersion
 * @property {number} now Unix ms.
 * @property {number} [lastUpdateAt] Unix ms — for stale-data check.
 * @property {string} [lastSignalKey] Dedup key of the last emitted signal.
 * @property {number} [lastSignalAt] Unix ms — when the last signal emitted.
 *
 * @typedef {{ ok: true } | { ok: false; reason: string }} FilterResult
 *
 * @typedef {{ direction: "RISE" | "FALL" | "WAIT", reasons: string[] }} RuleResult
 *
 * @typedef {{ ready: true, snapshot: IndicatorSnapshot }
 *         | { ready: false, reason: string }} AnalysisResult
 */

export {};
