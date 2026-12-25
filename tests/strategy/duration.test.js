import { test } from "node:test";
import assert from "node:assert/strict";
import { suggestDuration } from "../../assets/js/strategy/duration.js";

const baseSnap = {
  close: 100,
  candleTime: 0,
  emaFast: 100,
  emaSlow: 99,
  atr: 0.5,
  atrNormalized: 0.005,
};

test("suggestDuration returns 1 for weak momentum", () => {
  const r = suggestDuration({ ...baseSnap, rsi: 55 }, {});
  assert.equal(r.minutes, 1);
  assert.equal(r.experimental, true);
});

test("suggestDuration returns 2 for moderate momentum", () => {
  const r = suggestDuration({ ...baseSnap, rsi: 65 }, {});
  assert.equal(r.minutes, 2);
});

test("suggestDuration returns 3 for strong momentum (both directions)", () => {
  assert.equal(suggestDuration({ ...baseSnap, rsi: 80 }, {}).minutes, 3);
  assert.equal(suggestDuration({ ...baseSnap, rsi: 20 }, {}).minutes, 3);
});

test("suggestDuration always marks experimental", () => {
  for (const rsiVal of [50, 55, 60, 70, 80]) {
    assert.equal(suggestDuration({ ...baseSnap, rsi: rsiVal }, {}).experimental, true);
  }
});
