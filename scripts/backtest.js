

// Usage: node scripts/backtest.js <fixture.json> [symbol] [displayName]
import fs from "node:fs";
import { createConfig } from "../assets/js/config.js";
import { replay } from "../assets/js/backtest/replay.js";
import { checkOutcome } from "../assets/js/backtest/outcomes.js";
import { buildReport, formatReport } from "../assets/js/backtest/report.js";

const args = process.argv.slice(2);
if (args.length < 1) {
  console.error("Usage: node scripts/backtest.js <fixture.json> [symbol] [displayName]");
  process.exit(1);
}
const fixturePath = args[0];
if (!fs.existsSync(fixturePath)) {
  console.error(`File not found: ${fixturePath}`);
  process.exit(1);
}

const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
const symbol = args[1] ?? fixture.symbol ?? "SYNTH";
const displayName = args[2] ?? symbol;
const granularity = fixture.granularity ?? 60;

const baseConfig = createConfig();
const config = { ...baseConfig, candleGranularity: granularity };

const emitted = replay({
  candles: fixture.candles,
  config,
  symbol,
  displayName,
  strategyVersion: baseConfig.strategyVersion,
});

const rows = emitted.map((e) => ({
  signal: e.signal,
  decisionIndex: e.decisionIndex,
  outcome: checkOutcome(e.signal, e.decisionIndex, fixture.candles, granularity),
}));

console.log(`Fixture: ${fixturePath}`);
console.log(`Candles: ${fixture.candles.length}  Signals emitted: ${emitted.length}`);
console.log("");
console.log(formatReport(buildReport(rows)));
console.log("");
console.log("'decisive' = wins + losses. Ties and unknowns excluded from win rate.");
console.log("Small samples. Do not infer profitability from this output alone.");
