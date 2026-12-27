// @ts-check

import Alpine from "https://cdn.jsdelivr.net/npm/alpinejs@3.14.1/dist/module.esm.js";
import { createConfig } from "./config.js";
import { createAppState } from "./state/app-state.js";
import { DerivConnection } from "./deriv/connection.js";
import { requestActiveSymbols, pickCandidates } from "./deriv/symbols.js";
import { requestCandles } from "./deriv/history.js";
import { subscribeTicks } from "./deriv/subscriptions.js";
import { CandleStore } from "./deriv/candle-store.js";
import { SubscriptionManager } from "./deriv/subscription-manager.js";
import { ema, latestEma } from "./indicators/ema.js";
import { analyze } from "./strategy/analyzer.js";
import { evaluateSignal, SignalTracker } from "./strategy/signal-engine.js";
import { ChartController } from "./chart/chart-controller.js";
import { loadHistory, saveHistory, appendSignal } from "./storage/signal-history.js";
import { SessionTracker } from "./utils/session.js";
import { guardedStart } from "./utils/lifecycle.js";
import { isStale } from "./utils/time.js";
import { decimalsForPipSize } from "./utils/format.js";
import { createLogger } from "./utils/logger.js";
import { notifyTelegram } from "./notifications/telegram-client.js";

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
  if (config.telegramEnabled && config.notificationEndpoint) {
    state.telegram = "configured";
  }

  const connection = new DerivConnection(config.derivWsEndpoint);
  const store = new CandleStore();
  const tracker = new SignalTracker();
  const subManager = new SubscriptionManager();
  const sessionTracker = new SessionTracker();
  /** @type {ChartController | null} */
  let chart = null;
  /** @type {ReturnType<typeof setInterval> | null} */
  let staleTimer = null;

  connection.onStatus((status) => {
    state.connection = status;
    if (status !== "connected") {
      for (const asset of state.assets) {
        if (asset.enabled) asset.signal = "DATA STALE";
      }
      // Connection is dead — forget subscriptions without trying to
      // unsubscribe (server already invalidated them).
      subManager.dropAll();
    } else if (state.monitoring && state.assets.length > 0) {
      // Reconnected after a drop — re-establish everything under a fresh
      // session so any in-flight work from the previous attempt bails.
      const session = sessionTracker.next();
      void reconnectAll(session);
    }
  });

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

  /** @param {string} symbol */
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
   * Full per-symbol setup: subscribe first (buffering ticks), then load
   * history, then apply the buffered ticks in order. Session-gated so
   * cancelled setups bail cleanly.
   *
   * @param {string} symbol
   * @param {import("./state/app-state.js").AssetRow} asset
   * @param {number} session
   */
  async function setupSymbol(symbol, asset, session) {
    if (!sessionTracker.isCurrent(session)) return;
    store.setGranularity(symbol, config.candleGranularity);

    let historyLoaded = false;
    /** @type {import("./deriv/subscriptions.js").Tick[]} */
    const buffer = [];

    // --- 1. Subscribe first so ticks arriving during history load are
    // captured instead of dropped.
    /** @type {import("./deriv/subscriptions.js").TickSubscription} */
    let sub;
    try {
      sub = await subscribeTicks(connection, symbol, (tick) => {
        if (!sessionTracker.isCurrent(session)) return;
        if (!historyLoaded) {
          buffer.push(tick);
          return;
        }
        handleTick(symbol, tick);
      });
    } catch (err) {
      if (!sessionTracker.isCurrent(session)) return;
      log.error(`subscribe failed for ${symbol}`, err);
      asset.error = String(err);
      return;
    }
    if (!sessionTracker.isCurrent(session)) {
      try {
        await sub.unsubscribe();
      } catch {
        // ignore
      }
      return;
    }
    await subManager.add(symbol, sub.unsubscribe);
    asset.error = null;

    // --- 2. Load history now that ticks are buffered.
    /** @type {import("./deriv/history.js").Candle[]} */
    let history;
    try {
      history = await requestCandles(
        connection,
        symbol,
        config.candleGranularity,
        config.warmupCandles
      );
    } catch (err) {
      if (!sessionTracker.isCurrent(session)) return;
      log.error(`history load failed for ${symbol}`, err);
      asset.error = String(err);
      return;
    }
    if (!sessionTracker.isCurrent(session)) return;

    store.setHistory(symbol, history);
    historyLoaded = true;
    if (symbol === state.selectedSymbol) renderChartFull();

    // --- 3. Apply buffered ticks in order.
    for (const t of buffer) {
      if (!sessionTracker.isCurrent(session)) return;
      handleTick(symbol, t);
    }
  }

  /** @param {number} session */
  async function reconnectAll(session) {
    subManager.dropAll();
    for (const asset of state.assets) {
      if (!sessionTracker.isCurrent(session)) return;
      if (!asset.enabled) continue;
      try {
        await setupSymbol(asset.symbol, asset, session);
      } catch (err) {
        log.error(`reconnect failed for ${asset.symbol}`, err);
        asset.error = String(err);
      }
    }
  }

  /**
   * @param {string} symbol
   * @param {import("./deriv/subscriptions.js").Tick} tick
   */
  function handleTick(symbol, tick) {
    const asset = state.assets.find((a) => a.symbol === symbol);
    if (!asset) return;

    // Fresh tick means the feed is live again — clear stale / error flags.
    if (asset.signal === "DATA STALE") asset.signal = "WAIT";
    if (asset.error) asset.error = null;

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
    // re-render on rollover.
    if (symbol === state.selectedSymbol) {
      if (finalized) renderChartFull();
      else if (current) updateChartLast(symbol);
    }

    // Signal evaluation on the confirmed finalized candle.
    if (finalized) {
      const candlesForEval = candles.slice(0, -1);
      const serverTimeMs = tick.epoch * 1000;
      const context = {
        symbol,
        displayName: asset.displayName,
        strategyVersion: config.strategyVersion,
        // Use the SERVER-provided epoch — not Date.now(). Device clock
        // skew (slow or fast) no longer affects "has the candle closed".
        now: serverTimeMs,
        lastUpdateAt: serverTimeMs,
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
        asset.signal = "WAIT";
      }
    }
  }

  /** @param {import("./strategy/signal-types.js").Signal} signal */
  function emitSignal(signal) {
    const asset = state.assets.find((a) => a.symbol === signal.symbol);
    const canNotify =
      config.telegramEnabled &&
      typeof config.notificationEndpoint === "string" &&
      config.notificationEndpoint.length > 0;
    const enriched = {
      ...signal,
      pipSize: asset?.pipSize ?? undefined,
      deliveryStatus: /** @type {"pending" | "not-configured"} */ (
        canNotify ? "pending" : "not-configured"
      ),
    };
    state.currentSignal = enriched;
    state.sessionSignals += 1;
    state.signalHistory = appendSignal(enriched, state.signalHistory);
    saveHistory(state.signalHistory);
    log.info(`signal emitted: ${enriched.symbol} ${enriched.direction}`, enriched.id);
    if (canNotify) {
      void deliverNotification(enriched);
    }
  }

  /**
   * Fire-and-forget POST to the Worker. Updates deliveryStatus on
   * success or failure. Never blocks the tick handler.
   *
   * @param {import("./strategy/signal-types.js").Signal} signal
   */
  async function deliverNotification(signal) {
    const result = await notifyTelegram(config.notificationEndpoint, signal);
    const status = result.ok ? "sent" : "failed";
    state.telegram = result.ok ? "configured" : "error";
    updateSignalDelivery(signal.id, status);
    if (!result.ok) {
      log.warn(`telegram delivery failed for ${signal.id}: ${result.error}`);
    } else {
      log.info(`telegram delivered for ${signal.id}`);
    }
  }

  /**
   * Update deliveryStatus on one signal in history + currentSignal.
   * Reassigns the array so Alpine's proxy sees the change.
   *
   * @param {string} signalId
   * @param {"sent" | "failed"} deliveryStatus
   */
  function updateSignalDelivery(signalId, deliveryStatus) {
    state.signalHistory = state.signalHistory.map((s) =>
      s.id === signalId ? { ...s, deliveryStatus } : s
    );
    saveHistory(state.signalHistory);
    if (state.currentSignal && state.currentSignal.id === signalId) {
      state.currentSignal = { ...state.currentSignal, deliveryStatus };
    }
  }

  function startStaleTimer() {
    if (staleTimer) return;
    staleTimer = setInterval(() => {
      if (!state.monitoring) return;
      const now = Date.now();
      for (const asset of state.assets) {
        const lastUpdate = store.getLastUpdateAt(asset.symbol);
        if (lastUpdate == null) continue; // no data yet — not stale, just waiting
        if (isStale(lastUpdate, config.staleDataThresholdMs, now)) {
          if (asset.signal !== "DATA STALE") asset.signal = "DATA STALE";
        }
      }
    }, 1000);
  }

  function stopStaleTimer() {
    if (staleTimer) {
      clearInterval(staleTimer);
      staleTimer = null;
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
    get sessionSignalCount() { return state.sessionSignals; },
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

    get chartStatusLabel() {
      void state.lastUpdateAt;
      if (!state.selectedSymbol) return "Select an asset to view its chart.";
      if (!state.monitoring) return "Not monitoring.";
      const candles = store.getCandles(state.selectedSymbol);
      if (candles.length === 0) return "Loading chart data\u2026";
      const asset = state.assets.find((a) => a.symbol === state.selectedSymbol);
      const label = asset?.displayName ?? state.selectedSymbol;
      return `${label} \u2014 ${candles.length} candles`;
    },

    get recentHistory() {
      return [...state.signalHistory].reverse().slice(0, 20);
    },

    async toggleMonitoring() {
      if (state.monitoring) {
        state.monitoring = false;
        // Invalidate any in-flight work (setupSymbol awaiting history).
        sessionTracker.next();
        stopStaleTimer();
        // Unsubscribe through the live connection, then drop everything.
        await subManager.clearAll();
        tracker.clearAll();
        connection.disconnect();
        state.selectedSymbol = null;
        chart?.clear();
        return;
      }

      state.monitoring = true;
      const session = sessionTracker.next();

      try {
        await guardedStart(connection, async () => {
          await connection.connect();
          const active = await requestActiveSymbols(connection);
          if (!sessionTracker.isCurrent(session)) return;

          const candidates = pickCandidates(active, config.candidateSymbols);

          state.assets = candidates.map((s) => ({
            symbol: s.symbol,
            displayName: s.displayName,
            pipSize: s.pipSize,
            enabled: true,
            price: null,
            rsi: null,
            atr: null,
            emaFast: null,
            emaSlow: null,
            volatilityPassing: false,
            signal: "WAIT",
            lastSignalAt: null,
            error: null,
          }));

          if (candidates.length > 0 && !state.selectedSymbol) {
            state.selectedSymbol = candidates[0].symbol;
          }

          startStaleTimer();

          const results = await Promise.allSettled(
            candidates.map((s) => {
              const asset = state.assets.find((a) => a.symbol === s.symbol);
              if (!asset) return Promise.resolve();
              return setupSymbol(s.symbol, asset, session);
            })
          );
          if (!sessionTracker.isCurrent(session)) return;

          // Surface per-symbol failures.
          for (let i = 0; i < results.length; i++) {
            const r = results[i];
            if (r.status === "rejected") {
              const symbol = candidates[i]?.symbol ?? `#${i}`;
              log.error(`setup failed for ${symbol}`, r.reason);
              const asset = state.assets.find((a) => a.symbol === symbol);
              if (asset) asset.error = String(r.reason);
            }
          }
        });
      } catch (err) {
        // guardedStart already called connection.disconnect().
        log.error("Failed to start monitoring", err);
        state.monitoring = false;
        stopStaleTimer();
      }
    },

    /** @param {string} symbol */
    selectSymbol(symbol) {
      if (state.selectedSymbol === symbol) return;
      state.selectedSymbol = symbol;
      renderChartFull();
    },

    /**
     * @param {number | null | undefined} value
     * @param {number | null | undefined} [pipSize]
     * @returns {string}
     */
    formatPrice(value, pipSize) {
      if (value == null || !Number.isFinite(value)) return "\u2014";
      const decimals =
        pipSize != null && Number.isFinite(pipSize)
          ? decimalsForPipSize(pipSize)
          : value < 1
            ? 5
            : 3;
      return value.toFixed(decimals);
    },
    /** @param {number | null | undefined} value */
    formatIndicator(value) {
      if (value == null || !Number.isFinite(value)) return "\u2014";
      return value.toFixed(2);
    },
    /** @param {string} signal */
    signalBadgeClass(signal) {
      return signalClasses[signal] ?? "text-bg-secondary";
    },
    /** @param {string | undefined} status */
    deliveryBadgeClass(status) {
      return deliveryClasses[status ?? "pending"] ?? "text-bg-secondary";
    },
    /** @param {import("./state/app-state.js").AssetRow} asset */
    emaLabelFor(asset) {
      if (asset.emaFast == null || asset.emaSlow == null) return "\u2014";
      if (asset.emaFast > asset.emaSlow) return `${config.emaFastPeriod}>${config.emaSlowPeriod}`;
      if (asset.emaFast < asset.emaSlow) return `${config.emaFastPeriod}<${config.emaSlowPeriod}`;
      return "=";
    },
    /** @param {import("./state/app-state.js").AssetRow} asset */
    emaTooltipFor(asset) {
      if (asset.emaFast == null || asset.emaSlow == null) return "";
      return `EMA${config.emaFastPeriod}: ${asset.emaFast.toFixed(5)}, EMA${config.emaSlowPeriod}: ${asset.emaSlow.toFixed(5)}`;
    },
    /** @param {number | null | undefined} epochSeconds */
    formatTime(epochSeconds) {
      if (epochSeconds == null || !Number.isFinite(epochSeconds)) return "\u2014";
      return new Date(epochSeconds * 1000).toLocaleTimeString();
    },
    /**
     * Display the candle's CLOSE time (candleTime + granularity).
     * @param {import("./strategy/signal-types.js").Signal} signal
     */
    formatCandleClose(signal) {
      if (signal.candleTime == null || !Number.isFinite(signal.candleTime)) return "\u2014";
      const closeEpoch = signal.candleTime + config.candleGranularity;
      return new Date(closeEpoch * 1000).toLocaleTimeString();
    },
    /** @param {import("./strategy/signal-types.js").Signal} signal */
    formatDuration(signal) {
      if (signal.suggestedDurationMinutes == null) return "\u2014";
      const suffix = signal.durationExperimental ? " (exp.)" : "";
      return `${signal.suggestedDurationMinutes}m${suffix}`;
    },
  };
});

window.Alpine = Alpine;
Alpine.start();
