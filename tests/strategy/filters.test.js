import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkVolatility,
  checkCooldown,
  checkStale,
} from "../../assets/js/strategy/filters.js";

const config = { atrMinNormalized: 0.0001, atrMaxNormalized: 0.05 };

test("checkVolatility accepts a value inside the band", () => {
  assert.equal(checkVolatility(0.01, config).ok, true);
});

test("checkVolatility rejects below-minimum values", () => {
  const result = checkVolatility(0.00001, config);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.reason, /below minimum/);
});

test("checkVolatility rejects above-maximum values", () => {
  const result = checkVolatility(0.5, config);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.reason, /above maximum/);
});

test("checkVolatility rejects null/NaN", () => {
  assert.equal(checkVolatility(null, config).ok, false);
  assert.equal(checkVolatility(NaN, config).ok, false);
});

test("checkCooldown passes when no previous signal", () => {
  assert.equal(checkCooldown(undefined, 1000, 60000).ok, true);
});

test("checkCooldown passes when cooldown has elapsed", () => {
  assert.equal(checkCooldown(1000, 62000, 60000).ok, true);
});

test("checkCooldown blocks when within window and reports remaining seconds", () => {
  const result = checkCooldown(1000, 30000, 60000);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.remainingSeconds, 31);
    assert.match(result.reason, /cooldown active/);
  }
});

test("checkStale passes when no timestamp supplied", () => {
  assert.equal(checkStale(undefined, 5000, 5000).ok, true);
});

test("checkStale passes when age is within threshold", () => {
  assert.equal(checkStale(9000, 10000, 5000).ok, true);
});

test("checkStale rejects when age exceeds threshold", () => {
  const result = checkStale(1000, 10000, 5000);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.reason, /stale/);
});
