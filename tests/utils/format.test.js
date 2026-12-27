import { test } from "node:test";
import assert from "node:assert/strict";
import { decimalsForPipSize } from "../../assets/js/utils/format.js";

test("decimalsForPipSize: 0.001 → 3", () => {
  assert.equal(decimalsForPipSize(0.001), 3);
});

test("decimalsForPipSize: 0.0001 → 4", () => {
  assert.equal(decimalsForPipSize(0.0001), 4);
});

test("decimalsForPipSize: 1 → 0", () => {
  assert.equal(decimalsForPipSize(1), 0);
});

test("decimalsForPipSize: 0.5 → 1", () => {
  assert.equal(decimalsForPipSize(0.5), 1);
});

test("decimalsForPipSize: null/undefined/NaN falls back to 4", () => {
  assert.equal(decimalsForPipSize(null), 4);
  assert.equal(decimalsForPipSize(undefined), 4);
  assert.equal(decimalsForPipSize(NaN), 4);
});
