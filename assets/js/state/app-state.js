// @ts-check

/** @typedef {import("../strategy/signal-types.js").Signal} Signal */

/**
 * @typedef {"connecting" | "connected" | "reconnecting" | "disconnected"} ConnectionStatus
 * @typedef {"configured" | "disabled" | "error"} TelegramStatus
 * @typedef {"RISE" | "FALL" | "WAIT" | "DATA STALE"} SignalState
 *
 * @typedef {Object} AssetRow
 * @property {string} symbol
 * @property {string} displayName
 * @property {number | null} pipSize
 * @property {boolean} enabled
 * @property {number | null} price
 * @property {number | null} rsi
 * @property {number | null} atr
 * @property {number | null} emaFast
 * @property {number | null} emaSlow
 * @property {boolean} volatilityPassing
 * @property {SignalState} signal
 * @property {number | null} lastSignalAt Unix ms.
 * @property {string | null} error Last per-symbol failure (subscribe/history).
 *
 * @typedef {Object} AppState
 * @property {AssetRow[]} assets
 * @property {boolean} monitoring
 * @property {ConnectionStatus} connection
 * @property {TelegramStatus} telegram
 * @property {number | null} lastUpdateAt
 * @property {number} sessionSignals
 * @property {string | null} selectedSymbol
 * @property {Signal | null} currentSignal
 * @property {Signal[]} signalHistory
 */

/**
 * @returns {AppState}
 */
export function createAppState() {
  return {
    assets: [],
    monitoring: false,
    connection: "disconnected",
    telegram: "disabled",
    lastUpdateAt: null,
    sessionSignals: 0,
    selectedSymbol: null,
    currentSignal: null,
    signalHistory: [],
  };
}
