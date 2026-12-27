import { test } from "node:test";
import assert from "node:assert/strict";
import { guardedStart } from "../../assets/js/utils/lifecycle.js";

test("guardedStart calls disconnect on failure", async () => {
  let disconnectCalled = false;
  const connection = { disconnect() { disconnectCalled = true; } };
  await assert.rejects(
    guardedStart(connection, async () => {
      throw new Error("boom");
    }),
    /boom/
  );
  assert.equal(disconnectCalled, true);
});

test("guardedStart does not disconnect on success", async () => {
  let disconnectCalled = false;
  const connection = { disconnect() { disconnectCalled = true; } };
  await guardedStart(connection, async () => {
    /* no-op */
  });
  assert.equal(disconnectCalled, false);
});

test("guardedStart swallows disconnect errors during cleanup", async () => {
  const connection = {
    disconnect() {
      throw new Error("disconnect-failed");
    },
  };
  await assert.rejects(
    guardedStart(connection, async () => {
      throw new Error("startup-failed");
    }),
    /startup-failed/
  );
});
