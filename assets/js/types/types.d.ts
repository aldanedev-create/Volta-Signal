// Ambient types for CDN-loaded libraries and globals used by Volta Signal.

declare module "https://cdn.jsdelivr.net/npm/alpinejs@3.14.1/dist/module.esm.js" {
  interface AlpineStatic {
    data<T extends object>(name: string, callback: () => T): void;
    reactive<T extends object>(target: T): T;
    start(): void;
  }
  const Alpine: AlpineStatic;
  export default Alpine;
}

interface LwcSeries {
  setData(data: unknown[]): void;
  update(data: unknown): void;
}

interface LwcChart {
  addSeries(seriesType: unknown, options?: Record<string, unknown>): LwcSeries;
  timeScale(): { fitContent(): void; scrollToRealTime(): void };
  applyOptions(options: Record<string, unknown>): void;
  remove(): void;
}

declare const LightweightCharts: {
  CandlestickSeries: unknown;
  LineSeries: unknown;
  createChart(container: HTMLElement, options?: Record<string, unknown>): LwcChart;
};

interface Window {
  Alpine?: unknown;
}
