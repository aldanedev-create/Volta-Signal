// @ts-check

/**
 * @typedef {Object} VoltaConfig
 * @property {string} appName
 * @property {string} strategyVersion
 * @property {string} derivWsEndpoint
 * @property {60 | 120 | 180 | 300} candleGranularity
 * @property {number} warmupCandles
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
 * @property {string[]} candidateSymbols
 * @property {string} notificationEndpoint
 * @property {boolean} telegramEnabled
 */

/**
 * Non-secret defaults only. Never place Telegram tokens or account
 * credentials here.
 *
 * Threshold defaults are initial hypotheses for backtesting — see
 * docs/05-market-data-and-strategy.md.
 *
 * @returns {VoltaConfig}
 */
export function createConfig() {
  return {
    appName: "Volta Signal",
    strategyVersion: "v1.0.0",
    derivWsEndpoint: "wss://api.derivws.com/trading/v1/options/ws/public",
    candleGranularity: 60,
    warmupCandles: 200,
    emaFastPeriod: 9,
    emaSlowPeriod: 21,
    rsiPeriod: 14,
    atrPeriod: 14,
    rsiMomentumThresholdRise: 55,
    rsiMomentumThresholdFall: 45,
    rsiOverboughtThreshold: 70,
    rsiOversoldThreshold: 30,
    atrMinNormalized: 0.0001,
    atrMaxNormalized: 0.05,
    cooldownSeconds: 60,
    staleDataThresholdMs: 5000,
    candidateSymbols: ["R_10", "R_25", "R_50", "R_75", "R_100", "1HZ100V"],
    notificationEndpoint: "https://volta-signal-notifier.adminalchicken.workers.dev/signal",
    telegramEnabled: true,
  };
}
