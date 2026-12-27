// @ts-check

/**
 * @typedef {Object} ReportRow
 * @property {string} symbol
 * @property {"RISE" | "FALL"} direction
 * @property {number} durationMinutes
 * @property {number} total
 * @property {number} wins
 * @property {number} losses
 * @property {number} ties
 * @property {number} unknown
 * @property {number} decisiveSignals wins + losses
 * @property {number | null} winRate wins / decisiveSignals, or null
 *
 * @typedef {Object} BacktestRow
 * @property {import("../strategy/signal-types.js").Signal} signal
 * @property {number} decisionIndex
 * @property {import("./outcomes.js").OutcomeResult} outcome
 */

/**
 * Aggregate backtest rows into per-(symbol, direction, duration) groups.
 *
 * @param {BacktestRow[]} rows
 * @returns {ReportRow[]}
 */
export function buildReport(rows) {
  /** @type {Map<string, ReportRow>} */
  const groups = new Map();

  for (const row of rows) {
    if (row.signal.suggestedDurationMinutes == null) continue;
    if (row.signal.direction !== "RISE" && row.signal.direction !== "FALL") continue;

    const key = `${row.signal.symbol}|${row.signal.direction}|${row.signal.suggestedDurationMinutes}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        symbol: row.signal.symbol,
        direction: row.signal.direction,
        durationMinutes: row.signal.suggestedDurationMinutes,
        total: 0,
        wins: 0,
        losses: 0,
        ties: 0,
        unknown: 0,
        decisiveSignals: 0,
        winRate: null,
      };
      groups.set(key, g);
    }

    g.total += 1;
    if (row.outcome.outcome === "win") g.wins += 1;
    else if (row.outcome.outcome === "loss") g.losses += 1;
    else if (row.outcome.outcome === "tie") g.ties += 1;
    else g.unknown += 1;
  }

  for (const g of groups.values()) {
    g.decisiveSignals = g.wins + g.losses;
    g.winRate = g.decisiveSignals > 0 ? g.wins / g.decisiveSignals : null;
  }

  return [...groups.values()].sort((a, b) => {
    if (a.symbol !== b.symbol) return a.symbol.localeCompare(b.symbol);
    if (a.direction !== b.direction) return a.direction.localeCompare(b.direction);
    return a.durationMinutes - b.durationMinutes;
  });
}

/**
 * @param {ReportRow[]} rows
 * @returns {string}
 */
export function formatReport(rows) {
  if (rows.length === 0) return "No signals in dataset.";

  const headers = ["Symbol", "Dir", "Dur", "Total", "W", "L", "Tie", "? ", "Win rate"];
  const widths = headers.map((h) => h.length);

  /** @type {string[][]} */
  const data = rows.map((r) => [
    r.symbol,
    r.direction,
    `${r.durationMinutes}m`,
    String(r.total),
    String(r.wins),
    String(r.losses),
    String(r.ties),
    String(r.unknown),
    r.winRate == null
      ? "n/a"
      : `${(r.winRate * 100).toFixed(1)}% (n=${r.decisiveSignals})`,
  ]);

  for (const row of data) {
    row.forEach((cell, i) => {
      if (cell.length > widths[i]) widths[i] = cell.length;
    });
  }

  /** @param {string} s @param {number} w */
  const pad = (s, w) => s.padEnd(w);
  const sep = widths.map((w) => "-".repeat(w)).join("  ");
  const lines = [
    headers.map((h, i) => pad(h, widths[i])).join("  "),
    sep,
    ...data.map((row) => row.map((c, i) => pad(c, widths[i])).join("  ")),
  ];
  return lines.join("\n");
}
