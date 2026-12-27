import { test } from "node:test";
import assert from "node:assert/strict";
import { isStale, candleStartTime } from "../../assets/js/utils/time.js";

test("isStale returns true when lastUpdateAt is null", () => {
  assert.equal(isStale(null, 5000, 10000), true);
  assert.equal(isStale(undefined, 5000, 10000), true);
});

test("isStale returns false when age is within threshold", () => {
  assert.equal(isStale(9000, 5000, 10000), false);
});

test("isStale returns true when age exceeds threshold", () => {
  assert.equal(isStale(1000, 5000, 10000), true);
});

test("isStale uses injectable now (device-clock independent)", () => {
  // Device "now" is far in the future — injectable `now` overrides.
  assert.equal(isStale(9000, 5000, 10000), false);
  // Injectable now is far in the future — marks stale.
  assert.equal(isStale(9000, 5000, 999_999_999), true);
});

test("candleStartTime floors to interval boundary", () => {
  assert.equal(candleStartTime(125, 60), 120);
  assert.equal(candleStartTime(179, 60), 120);
  assert.equal(candleStartTime(180, 60), 180);
});
