import { test } from "node:test";
import assert from "node:assert/strict";
import { RateLimiter, DedupStore } from "../../worker/src/limits.js";

test("RateLimiter allows up to limit within the window", () => {
  const rl = new RateLimiter({ windowMs: 60_000, limit: 3 });
  assert.equal(rl.check("ip1", 1000).ok, true);
  assert.equal(rl.check("ip1", 2000).ok, true);
  assert.equal(rl.check("ip1", 3000).ok, true);
  const r = rl.check("ip1", 4000);
  assert.equal(r.ok, false);
  if (!r.ok) {
    // First event at 1000 expires at 61_000; current time is 4000 → 57_000ms
    assert.equal(r.retryAfterMs, 57_000);
  }
});

test("RateLimiter frees slots after window passes", () => {
  const rl = new RateLimiter({ windowMs: 60_000, limit: 2 });
  assert.equal(rl.check("ip1", 1000).ok, true);
  assert.equal(rl.check("ip1", 2000).ok, true);
  assert.equal(rl.check("ip1", 3000).ok, false);
  assert.equal(rl.check("ip1", 61_001).ok, true);
});

test("RateLimiter keys are independent per client", () => {
  const rl = new RateLimiter({ windowMs: 60_000, limit: 1 });
  assert.equal(rl.check("ip1", 1000).ok, true);
  assert.equal(rl.check("ip2", 1000).ok, true);
  assert.equal(rl.check("ip1", 2000).ok, false);
  assert.equal(rl.check("ip2", 2000).ok, false);
});

test("DedupStore returns true for a new key", () => {
  const d = new DedupStore({ ttlMs: 60_000 });
  assert.equal(d.seen("sig-1", 1000), true);
});

test("DedupStore returns false for repeat within TTL", () => {
  const d = new DedupStore({ ttlMs: 60_000 });
  assert.equal(d.seen("sig-1", 1000), true);
  assert.equal(d.seen("sig-1", 5000), false);
  assert.equal(d.seen("sig-1", 30_000), false);
});

test("DedupStore allows repeat after TTL", () => {
  const d = new DedupStore({ ttlMs: 60_000 });
  assert.equal(d.seen("sig-1", 1000), true);
  assert.equal(d.seen("sig-1", 61_001), true);
});

test("DedupStore keys are independent", () => {
  const d = new DedupStore({ ttlMs: 60_000 });
  assert.equal(d.seen("sig-1", 1000), true);
  assert.equal(d.seen("sig-2", 1000), true);
  assert.equal(d.seen("sig-1", 2000), false);
  assert.equal(d.seen("sig-2", 2000), false);
});

test("DedupStore prune removes expired entries", () => {
  const d = new DedupStore({ ttlMs: 60_000 });
  d.seen("sig-1", 1000);
  d.seen("sig-2", 1000);
  d.prune(100_000);
  assert.equal(d.seen("sig-1", 100_001), true);
  assert.equal(d.seen("sig-2", 100_001), true);
});
