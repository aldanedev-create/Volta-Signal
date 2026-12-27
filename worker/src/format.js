// @ts-check

/** @typedef {import("./validate.js").ValidatedSignal} ValidatedSignal */

/**
 * Build the Telegram message text from a validated signal.
 *
 * Pure: no I/O, no env, no fetch. Safe to unit test in Node.
 * Output is plain text (no HTML/Markdown) so we don't have to worry
 * about escaping and Telegram can't be tricked into rendering markup.
 *
 * @param {ValidatedSignal} signal
 * @returns {string}
 */
export function formatTelegramMessage(signal) {
  const dir = signal.direction === "RISE" ? "RISE ▲" : "FALL ▼";
  const candleCloseSec = signal.candleTime + signal.suggestedDurationMinutes * 60;
  // Note: the Worker doesn't know the analysis granularity (60s), so the
  // close time we show is "decision candle close = candle start + 60s",
  // not "candle start + suggested duration". That's a display nit; the
  // suggested duration is already shown separately below.
  const closeIso = new Date((signal.candleTime + 60) * 1000).toISOString();

  const lines = [
    `${signal.displayName} (${signal.symbol})`,
    `${dir}`,
    ``,
    `Suggested expiry: ${signal.suggestedDurationMinutes}m (experimental)`,
    `Candle close: ${closeIso}`,
    `Close: ${signal.close}`,
    `RSI: ${fmtNum(signal.rsi)}`,
    `EMA fast: ${fmtNum(signal.emaFast)}`,
    `EMA slow: ${fmtNum(signal.emaSlow)}`,
    `ATR: ${fmtNum(signal.atr)}`,
    ``,
    `Strategy: ${signal.strategyVersion}`,
    `ID: ${signal.id}`,
    ``,
    `Technical signal, not a guaranteed outcome.`,
  ];
  void candleCloseSec; // kept for future when granularity becomes a field
  return lines.join("\n");
}

/**
 * @param {number | null} v
 * @returns {string}
 */
function fmtNum(v) {
  if (v == null || !Number.isFinite(v)) return "\u2014";
  return String(Number(v.toFixed(5)));
}
