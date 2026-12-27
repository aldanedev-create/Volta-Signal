// Usage: node scripts/aggregate-backtest.js
// Reads every *-1m.json fixture in tests/fixtures/ and sums report rows
// across symbols per (direction, duration). Cross-symbol win rate is
// meaningful — win rate is per-signal regardless of price.
import fs from "node:fs";
import path from "node:path";
import { createConfig } from "../assets/js/config.js";
import { replay } from "../assets/js/backtest/replay.js";
import { checkOutcome } from "../assets/js/backtest/outcomes.js";
import { buildReport, formatReport } from "../assets/js/backtest/report.js";

const dir = "tests/fixtures";
const files = fs.readdirSync(dir).filter((f) => f.endsWith("-1m.json") && !f.startsWith("synthetic"));
if (files.length === 0) {
  console.error("No symbol fixtures found in tests/fixtures/");
  process.exit(1);
}

const baseConfig = createConfig();
const agg = new Map();

for (const file of files) {
  const fx = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
  const config = { ...baseConfig, candleGranularity: fx.granularity ?? 60 };
  const emitted = replay({
    candles: fx.candles,
    config,
    symbol: fx.symbol,
    displayName: fx.symbol,
    strategyVersion: baseConfig.strategyVersion,
  });
  const rows = emitted.map((e) => ({
    signal: e.signal,
    decisionIndex: e.decisionIndex,
    outcome: checkOutcome(e.signal, e.decisionIndex, fx.candles, config.candleGranularity),
  }));
  for (const r of buildReport(rows)) {
    const key = `${r.direction}|${r.durationMinutes}`;
    let g = agg.get(key);
    if (!g) {
      g = {
        symbol: `${files.length} symbols`,
        direction: r.direction,
        durationMinutes: r.durationMinutes,
        total: 0, wins: 0, losses: 0, ties: 0, unknown: 0,
        decisiveSignals: 0, winRate: null,
      };
      agg.set(key, g);
    }
    g.total += r.total;
    g.wins += r.wins;
    g.losses += r.losses;
    g.ties += r.ties;
    g.unknown += r.unknown;
  }
}

const final = [...agg.values()].map((g) => ({
  ...g,
  decisiveSignals: g.wins + g.losses,
  winRate: g.wins + g.losses > 0 ? g.wins / (g.wins + g.losses) : null,
})).sort((a, b) => {
  if (a.direction !== b.direction) return a.direction.localeCompare(b.direction);
  return a.durationMinutes - b.durationMinutes;
});

console.log(`Aggregated across ${files.length} symbols:`);
console.log("");
console.log(formatReport(final));
console.log("");
console.log("Cross-symbol win rate. Wider sample = tighter CI.");
console.log("95% CI half-width ≈ 1.96 * sqrt(p*(1-p)/n).");
console.log("At n=200+, a 55% rate is roughly break-even-ish for Deriv Rise/Fall.");
