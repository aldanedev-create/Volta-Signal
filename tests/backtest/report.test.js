import { test } from "node:test";
import assert from "node:assert/strict";
import { buildReport, formatReport } from "../../assets/js/backtest/report.js";

/** @param {string} id @param {"RISE"|"FALL"} dir @param {number} dur @param {"win"|"loss"|"tie"|"unknown"} outcome */
function row(id, dir, dur, outcome) {
  return {
    signal: {
      id, symbol: "SYNTH", displayName: "Synthetic", direction: dir,
      suggestedDurationMinutes: dur, candleTime: 0, generatedAt: 0,
      close: 100, rsi: 60, emaFast: 101, emaSlow: 99, atr: 0.5,
      reasons: [], strategyVersion: "test", durationExperimental: true, blockedBy: null,
    },
    decisionIndex: 0,
    outcome: {
      outcome,
      entryPrice: 100,
      exitPrice: outcome === "win" ? 105 : outcome === "loss" ? 95 : 100,
      exitIndex: 1,
    },
  };
}

test("buildReport aggregates wins and losses per group", () => {
  const rows = [
    row("a", "RISE", 1, "win"),
    row("b", "RISE", 1, "win"),
    row("c", "RISE", 1, "loss"),
    row("d", "FALL", 2, "tie"),
    row("e", "FALL", 2, "unknown"),
  ];
  const report = buildReport(rows);
  assert.equal(report.length, 2);
  const rise = report.find((r) => r.direction === "RISE");
  assert.ok(rise);
  assert.equal(rise.total, 3);
  assert.equal(rise.wins, 2);
  assert.equal(rise.losses, 1);
  assert.equal(rise.decisiveSignals, 3);
  assert.equal(rise.winRate, 2 / 3);
});

test("buildReport winRate is null when no decisive signals", () => {
  const rows = [row("a", "RISE", 1, "tie"), row("b", "RISE", 1, "unknown")];
  const report = buildReport(rows);
  assert.equal(report.length, 1);
  assert.equal(report[0].winRate, null);
});

test("buildReport ignores rows with no duration", () => {
  const bad = row("a", "RISE", 1, "win");
  // @ts-ignore deliberate null for the duration-absent case
  bad.signal.suggestedDurationMinutes = null;
  assert.deepEqual(buildReport([bad]), []);
});

test("formatReport renders empty message for no groups", () => {
  assert.match(formatReport([]), /No signals/);
});

test("formatReport renders a table without throwing", () => {
  const report = buildReport([row("a", "RISE", 1, "win"), row("b", "FALL", 2, "loss")]);
  const text = formatReport(report);
  assert.match(text, /Symbol/);
  assert.match(text, /SYNTH/);
  assert.match(text, /RISE/);
  assert.match(text, /FALL/);
});
