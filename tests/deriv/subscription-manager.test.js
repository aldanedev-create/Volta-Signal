import { test } from "node:test";
import assert from "node:assert/strict";
import { SubscriptionManager } from "../../assets/js/deriv/subscription-manager.js";

test("SubscriptionManager: add and has", async () => {
  const mgr = new SubscriptionManager();
  await mgr.add("R_10", async () => {});
  assert.equal(mgr.has("R_10"), true);
  assert.equal(mgr.size(), 1);
});

test("SubscriptionManager: dropAll clears without unsubscribing", async () => {
  const mgr = new SubscriptionManager();
  let unsubCalled = false;
  await mgr.add("R_10", async () => { unsubCalled = true; });
  mgr.dropAll();
  assert.equal(mgr.has("R_10"), false);
  assert.equal(mgr.size(), 0);
  assert.equal(unsubCalled, false);
});

test("SubscriptionManager: clearAll unsubscribes then clears", async () => {
  const mgr = new SubscriptionManager();
  let unsubCalled = false;
  await mgr.add("R_10", async () => { unsubCalled = true; });
  await mgr.clearAll();
  assert.equal(unsubCalled, true);
  assert.equal(mgr.has("R_10"), false);
  assert.equal(mgr.size(), 0);
});

test("SubscriptionManager: add replaces an existing subscription", async () => {
  const mgr = new SubscriptionManager();
  let firstCalled = false;
  let secondCalled = false;
  await mgr.add("R_10", async () => { firstCalled = true; });
  await mgr.add("R_10", async () => { secondCalled = true; });
  assert.equal(firstCalled, true);
  assert.equal(secondCalled, false);
  assert.equal(mgr.size(), 1);
});

test("SubscriptionManager: dropAll + re-add supports the reconnect pattern", async () => {
  const mgr = new SubscriptionManager();
  let oldUnsub = false;
  let newUnsub = false;
  await mgr.add("R_10", async () => { oldUnsub = true; });
  mgr.dropAll();
  await mgr.add("R_10", async () => { newUnsub = true; });
  assert.equal(oldUnsub, false); // dropAll must not try to unsubscribe
  assert.equal(mgr.has("R_10"), true);
  assert.equal(mgr.size(), 1);
  await mgr.clearAll();
  assert.equal(newUnsub, true);
});
