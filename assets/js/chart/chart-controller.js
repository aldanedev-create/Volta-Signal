// @ts-check

import { toCandleData, toLineData } from "./chart-series.js";
import { createLogger } from "../utils/logger.js";

/** @typedef {import("../deriv/history.js").Candle} Candle */

const log = createLogger("chart");

export class ChartController {
  /** @type {HTMLElement | null} */
  #container = null;
  /** @type {LwcChart | null} */
  #chart = null;
  /** @type {LwcSeries | null} */
  #candleSeries = null;
  /** @type {LwcSeries | null} */
  #emaFastSeries = null;
  /** @type {LwcSeries | null} */
  #emaSlowSeries = null;
  /** @type {ResizeObserver | null} */
  #resizeObserver = null;

  /** @param {HTMLElement} container */
  constructor(container) {
    this.#container = container;
  }

  isMounted() {
    return this.#chart !== null;
  }

  mount() {
    if (this.#chart) return;
    if (typeof LightweightCharts === "undefined") {
      log.error("LightweightCharts global not available — is the CDN script loaded?");
      return;
    }
    if (!this.#container) {
      log.error("chart container missing");
      return;
    }

    this.#chart = LightweightCharts.createChart(this.#container, {
      layout: {
        background: { color: "#1f2937" },
        textColor: "#9ca3af",
      },
      grid: {
        vertLines: { color: "#374151" },
        horzLines: { color: "#374151" },
      },
      rightPriceScale: { borderColor: "#374151" },
      timeScale: {
        borderColor: "#374151",
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: { mode: 1 },
    });

    this.#candleSeries = this.#chart.addSeries(LightweightCharts.CandlestickSeries, {
      upColor: "#22c55e",
      downColor: "#ef4444",
      borderVisible: false,
      wickUpColor: "#22c55e",
      wickDownColor: "#ef4444",
    });
    this.#emaFastSeries = this.#chart.addSeries(LightweightCharts.LineSeries, {
      color: "#60a5fa",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    this.#emaSlowSeries = this.#chart.addSeries(LightweightCharts.LineSeries, {
      color: "#f59e0b",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    this.#applySize();
    this.#resizeObserver = new ResizeObserver(() => this.#applySize());
    this.#resizeObserver.observe(this.#container);
  }

  #applySize() {
    if (!this.#container || !this.#chart) return;
    const rect = this.#container.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.#chart.applyOptions({ width: rect.width, height: rect.height });
    }
  }

  /**
   * Replace all series data. Call on symbol switch, initial render, and
   * candle rollover.
   *
   * @param {Candle[]} candles
   * @param {(number | null)[]} emaFast
   * @param {(number | null)[]} emaSlow
   */
  setData(candles, emaFast, emaSlow) {
    if (!this.#chart || !this.#candleSeries) return;
    this.#candleSeries.setData(toCandleData(candles));
    this.#emaFastSeries?.setData(toLineData(candles, emaFast));
    this.#emaSlowSeries?.setData(toLineData(candles, emaSlow));
    this.#chart.timeScale().fitContent();
  }

  /**
   * Incremental update for the forming candle. Safe to call every tick.
   *
   * @param {Candle} candle
   * @param {number | null} emaFastValue
   * @param {number | null} emaSlowValue
   */
  updateLast(candle, emaFastValue, emaSlowValue) {
    if (!this.#chart || !this.#candleSeries) return;
    if (!Number.isFinite(candle.time)) return;
    this.#candleSeries.update({
      time: candle.time,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
    });
    if (emaFastValue != null && Number.isFinite(emaFastValue)) {
      this.#emaFastSeries?.update({ time: candle.time, value: emaFastValue });
    }
    if (emaSlowValue != null && Number.isFinite(emaSlowValue)) {
      this.#emaSlowSeries?.update({ time: candle.time, value: emaSlowValue });
    }
  }

  clear() {
    if (!this.#chart) return;
    this.#candleSeries?.setData([]);
    this.#emaFastSeries?.setData([]);
    this.#emaSlowSeries?.setData([]);
  }

  dispose() {
    this.#resizeObserver?.disconnect();
    this.#resizeObserver = null;
    if (this.#chart) {
      this.#chart.remove();
    }
    this.#chart = null;
    this.#candleSeries = null;
    this.#emaFastSeries = null;
    this.#emaSlowSeries = null;
  }
}
