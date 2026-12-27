import { test } from "node:test";
import assert from "node:assert/strict";
import { SessionTracker } from "../../assets/js/utils/session.js";

test("SessionTracker: first next() starts at 1", () => {
  const t = new SessionTracker();
  assert.equal(t.next(), 1);
  assert.equal(t.getCurrent(), 1);
});

test("SessionTracker: next() invalidates previous session", () => {
  const t = new SessionTracker();
  const s1 = t.next();
  assert.equal(t.isCurrent(s1), true);
  const s2 = t.next();
  assert.equal(t.isCurrent(s1), false);
  assert.equal(t.isCurrent(s2), true);
});

test("SessionTracker: isCurrent returns false for ids never issued", () => {
  const t = new SessionTracker();
  t.next(); // current = 1
  assert.equal(t.isCurrent(99), false);
  assert.equal(t.isCurrent(0), false); // 0 is the pre-session state; after next() it is no longer current
});

test("SessionTracker: isCurrent(0) is true before any next() call", () => {
  // Documents the initial-session semantics: before the first next(),
  // anything tagged with 0 belongs to the initial (unstarted) session.
  // The app always calls next() before any isCurrent() check, so this
  // state is not reached in production.
  const t = new SessionTracker();
  assert.equal(t.getCurrent(), 0);
  assert.equal(t.isCurrent(0), true);
});
