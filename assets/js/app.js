// @ts-check

import Alpine from "https://cdn.jsdelivr.net/npm/alpinejs@3.14.1/dist/module.esm.js";
import { createConfig } from "./config.js";
import { createAppState } from "./state/app-state.js";
import { DerivConnection } from "./deriv/connection.js";
import { requestActiveSymbols, pickCandidates } from "./deriv/symbols.js";
import { requestCandles } from "./deriv/history.js";
import { subscribeTicks } from "./deriv/subscriptions.js";
import { CandleStore } from "./deriv/candle-store.js";
import { ema, latestEma } from "./indicators/ema.js";
import { analyze } from "./strategy/analyzer.js";
import { evaluateSignal, SignalTracker } from "./strategy/signal-engine.js";
import { ChartController } from "./chart/chart-controller.js";
import { loadHistory, saveHistory, appendSignal } from "./storage/signal-history.js";
import { createLogger } from "./utils/logger.js";

const config = createConfig();
const log = createLogger("app");

/** @type {Record<string, string>} */
const connectionLabels = {
  connecting: "Connecting",
  connected: "Connected",
  reconnecting: "Reconnecting",
  disconnected: "Disconnected",
};
/** @type {Record<string, string>} */
const connectionClasses = {
  connecting: "text-bg-secondary",
  connected: "text-bg-success",
  reconnecting: "text-bg-warning",
  disconnected: "text-bg-danger",
};
/** @type {Record<string, string>} */
const telegramLabels = {
  configured: "Telegram configured",
  disabled: "Telegram disabled",
  error: "Telegram error",
};
/** @type {Record<string, string>} */
const telegramClasses = {
  configured: "text-bg-success",
  disabled: "text-bg-secondary",
  error: "text-bg-danger",
};
/** @type {Record<string, string>} */
const signalClasses = {
  RISE: "text-bg-success",
  FALL: "text-bg-danger",
  WAIT: "text-bg-secondary",
  "DATA STALE": "text-bg-warning",
};
/** @type {Record<string, string>} */
const deliveryClasses = {
  pending: "text-bg-secondary",
  sent: "text-bg-success",
  failed: "text-bg-danger",
  "not-configured": "text-bg-secondary",
};

Alpine.data("voltaApp", () => {
  const state = Alpine.reactive(createAppState());
  state.signalHistory = loadHistory();

  const connection = new DerivConnection(config.derivWsEndpoint);
  const store = new CandleStore();
  const tracker = new SignalTracker();
  /** @type {Map<string, () => Promise<void>>} */
  const unsubscribers = new Map();
  /** @type {ChartController | null} */
  let chart = null;

  connection.onStatus((status) => {
    state.connection = status;
    if (status !== "connected") {
      for (const asset of state.assets) {
        if (asset.enabled) asset.signal = "DATA STALE";
      }
    }
  });

  /**
   * Render full chart for the currently selected symbol.
   */
  function renderChartFull() {
    if (!chart) return;
    const symbol = state.selectedSymbol;
    if (!symbol) {
      chart.clear();
      return;
    }
    const candles = store.getCandles(symbol);
    if (candles.length === 0) {
      chart.clear();
      return;
    }
    const closes = candles.map((c) => c.close);
    const emaFast = ema(closes, config.emaFastPeriod);
    const emaSlow = ema(closes, config.emaSlowPeriod);
    chart.setData(candles, emaFast, emaSlow);
  }

  /**
   * Incremental chart update on same-candle ticks.
   * @param {string} symbol
   */
  function updateChartLast(symbol) {
    if (!chart) return;
    if (symbol !== state.selectedSymbol) return;
    const candles = store.getCandles(symbol);
    if (candles.length === 0) return;
    const last = candles[candles.length - 1];
    const closes = candles.map((c) => c.close);
    const emaFastLast = latestEma(closes, config.emaFastPeriod);
    const emaSlowLast = latestEma(closes, config.emaSlowPeriod);
    chart.updateLast(last, emaFastLast, emaSlowLast);
  }

  /**
   * Append a signal to state and persist.
   * @param {import("./strategy/signal-types.js").Signal} signal
   */
  function emitSignal(signal) {
    const enriched = {
      ...signal,
      deliveryStatus: /** @type {"pending" | "not-configured"} */ (
        config.telegramEnabled ? "pending" : "not-configured"
      ),
    };
    state.currentSignal = enriched;
    state.sessionSignals += 1;
    state.signalHistory = appendSignal(enriched, state.signalHistory);
    saveHistory(state.signalHistory);
    log.info(`signal emitted: ${enriched.symbol} ${enriched.direction}`, enriched.id);
  }

  /**
   * Handle a live tick for a subscribed symbol.
   * @param {string} symbol
   * @param {{ symbol: string, epoch: number, quote: number }} tick
   */
  function handleTick(symbol, tick) {
    const asset = state.assets.find((a) => a.symbol === symbol);
    if (!asset) return;

    const { finalized, current } = store.applyTick(symbol, tick.epoch, tick.quote);
    asset.price = tick.quote;
    state.lastUpdateAt = Date.now();

    // Refresh indicator display values from current candle series.
    const candles = store.getCandles(symbol);
    const analysis = analyze(candles, config);
    if (analysis.ready) {
      asset.rsi = analysis.snapshot.rsi;
      asset.atr = analysis.snapshot.atr;
      asset.emaFast = analysis.snapshot.emaFast;
      asset.emaSlow = analysis.snapshot.emaSlow;
      asset.volatilityPassing =
        analysis.snapshot.atrNormalized >= config.atrMinNormalized &&
        analysis.snapshot.atrNormalized <= config.atrMaxNormalized;
    }

    // Chart updates — cheap incremental update for same candle, full
    // re-render on rollover (new candle appended, series shape changes).
    if (symbol === state.selectedSymbol) {
      if (finalized) renderChartFull();
      else if (current) updateChartLast(symbol);
    }

    // Signal evaluation on the confirmed finalized candle.
    if (finalized) {
      const candlesForEval = candles.slice(0, -1); // exclude forming candle
      const context = {
        symbol,
        displayName: asset.displayName,
        strategyVersion: config.strategyVersion,
        now: Date.now(),
        lastUpdateAt: store.getLastUpdateAt(symbol) ?? undefined,
        ...tracker.getContext(symbol),
      };
      const signal = evaluateSignal({ candles: candlesForEval, config, context });

      if (signal.direction === "RISE" || signal.direction === "FALL") {
        tracker.recordEmission(
          symbol,
          signal.candleTime,
          config.strategyVersion,
          signal.generatedAt
        );
        asset.signal = signal.direction;
        asset.lastSignalAt = signal.generatedAt;
        emitSignal(signal);
      } else if (!signal.blockedBy) {
        // Only overwrite to WAIT when evaluation actually ran to completion.
        asset.signal = "WAIT";
      }
    }
  }

  return {
    config,

    init() {
      const container = document.getElementById("chart");
      if (container) {
        chart = new ChartController(container);
        chart.mount();
      } else {
        log.warn("#chart container not found at init — chart disabled");
      }
    },

    // Read-only views of reactive state.
    get assets() { return state.assets; },
    get monitoring() { return state.monitoring; },
    get connection() { return state.connection; },
    get telegram() { return state.telegram; },
    get lastUpdateAt() { return state.lastUpdateAt; },
    get sessionSignals() { return state.sessionSignals; },
    get selectedSymbol() { return state.selectedSymbol; },
    get currentSignal() { return state.currentSignal; },
    get signalHistory() { return state.signalHistory; },

    // Header badges.
    get connectionLabel() {
      return connectionLabels[state.connection] ?? "Disconnected";
    },
    get connectionBadgeClass() {
      return connectionClasses[state.connection] ?? "text-bg-secondary";
    },
    get telegramLabel() {
      return telegramLabels[state.telegram] ?? "Telegram disabled";
    },
    get telegramBadgeClass() {
      return telegramClasses[state.telegram] ?? "text-bg-secondary";
    },

    // Overview card values.
    get enabledAssetCount() {
      return state.assets.filter((a) => a.enabled).length;
    },
    get sessionSignalCount() {
      return state.sessionSignals;
    },
    get volatilityPassingCount() {
      return state.assets.filter((a) => a.volatilityPassing).length;
    },
    get lastUpdateLabel() {
      return state.lastUpdateAt
        ? new Date(state.lastUpdateAt).toLocaleTimeString()
        : "\u2014";
    },
    get assetCountLabel() {
      return `${state.assets.length} assets`;
    },

    // Chart status text.
    get chartStatusLabel() {
      // Read reactive timestamp so this recomputes on tick.
      void state.lastUpdateAt;
      if (!state.selectedSymbol) return "Select an asset to view its chart.";
      if (!state.monitoring) return "Not monitoring.";
      const candles = store.getCandles(state.selectedSymbol);
      if (candles.length === 0) return "Loading chart data\u2026";
      const asset = state.assets.find((a) => a.symbol === state.selectedSymbol);
      const label = asset?.displayName ?? state.selectedSymbol;
      return `${label} \u2014 ${candles.length} candles`;
    },

    // History views.
    get recentHistory() {
      // Most recent first, capped for the table.
      return [...state.signalHistory].reverse().slice(0, 20);
    },

    // Actions.
    async toggleMonitoring() {
      if (state.monitoring) {
        state.monitoring = false;
        for (const unsub of unsubscribers.values()) {
          try {
            await unsub();
          } catch {
            // best-effort
          }
        }
        unsubscribers.clear();
        tracker.clearAll();
        connection.disconnect();
        state.selectedSymbol = null;
        chart?.clear();
        return;
      }

      state.monitoring = true;
      try {
        await connection.connect();
        const active = await requestActiveSymbols(connection);
        const candidates = pickCandidates(active, config.candidateSymbols);

        state.assets = candidates.map((s) => ({
          symbol: s.symbol,
          displayName: s.displayName,
          enabled: true,
          price: null,
          rsi: null,
          atr: null,
          emaFast: null,
          emaSlow: null,
          volatilityPassing: false,
          signal: "WAIT",
          lastSignalAt: null,
        }));

        if (candidates.length > 0 && !state.selectedSymbol) {
          state.selectedSymbol = candidates[0].symbol;
        }

        await Promise.allSettled(
          candidates.map(async (s) => {
            store.setGranularity(s.symbol, config.candleGranularity);
            const history = await requestCandles(
              connection,
              s.symbol,
              config.candleGranularity,
              config.warmupCandles
            );
            store.setHistory(s.symbol, history);
            if (s.symbol === state.selectedSymbol) renderChartFull();

            const sub = await subscribeTicks(connection, s.symbol, (tick) => {
              handleTick(s.symbol, tick);
            });
            unsubscribers.set(s.symbol, sub.unsubscribe);
          })
        );
      } catch (err) {
        log.error("Failed to start monitoring", err);
        state.monitoring = false;
      }
    },

    /** @param {string} symbol */
    selectSymbol(symbol) {
      if (state.selectedSymbol === symbol) return;
      state.selectedSymbol = symbol;
      renderChartFull();
    },

    // Formatting helpers.
    /**
     * @param {number | null | undefined} value
     * @returns {string}
     */
    formatPrice(value) {
      if (value == null || !Number.isFinite(value)) return "\u2014";
      return value.toFixed(value < 1 ? 5 : 3);
    },
    /**
     * @param {number | null | undefined} value
     * @returns {string}
     */
    formatIndicator(value) {
      if (value == null || !Number.isFinite(value)) return "\u2014";
      return value.toFixed(2);
    },
    /**
     * @param {string} signal
     * @returns {string}
     */
    signalBadgeClass(signal) {
      return signalClasses[signal] ?? "text-bg-secondary";
    },
    /**
     * @param {string | undefined} status
     * @returns {string}
     */
    deliveryBadgeClass(status) {
      return deliveryClasses[status ?? "pending"] ?? "text-bg-secondary";
    },
    /**
     * @param {import("./state/app-state.js").AssetRow} asset
     * @returns {string}
     */
    emaLabelFor(asset) {
      if (asset.emaFast == null || asset.emaSlow == null) return "\u2014";
      if (asset.emaFast > asset.emaSlow) {
        return `${config.emaFastPeriod}>${config.emaSlowPeriod}`;
      }
      if (asset.emaFast < asset.emaSlow) {
        return `${config.emaFastPeriod}<${config.emaSlowPeriod}`;
      }
      return "=";
    },
    /**
     * @param {import("./state/app-state.js").AssetRow} asset
     * @returns {string}
     */
    emaTooltipFor(asset) {
      if (asset.emaFast == null || asset.emaSlow == null) return "";
      return `EMA${config.emaFastPeriod}: ${asset.emaFast.toFixed(5)}, EMA${config.emaSlowPeriod}: ${asset.emaSlow.toFixed(5)}`;
    },
    /**
     * @param {number | null | undefined} epochSeconds
     * @returns {string}
     */
    formatTime(epochSeconds) {
      if (epochSeconds == null || !Number.isFinite(epochSeconds)) return "\u2014";
      return new Date(epochSeconds * 1000).toLocaleTimeString();
    },
    /**
     * @param {import("./strategy/signal-types.js").Signal} signal
     * @returns {string}
     */
    formatDuration(signal) {
      if (signal.suggestedDurationMinutes == null) return "\u2014";
      const suffix = signal.durationExperimental ? " (exp.)" : "";
      return `${signal.suggestedDurationMinutes}m${suffix}`;
    },
  };
});

window.Alpine = Alpine;
Alpine.start();
