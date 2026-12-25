// @ts-check

import { buildTicksSubscribeRequest, buildForgetRequest } from "./requests.js";

/** @typedef {import("./connection.js").DerivConnection} DerivConnection */

/**
 * @typedef {Object} Tick
 * @property {string} symbol
 * @property {number} epoch Unix seconds.
 * @property {number} quote
 */

/**
 * @typedef {Object} TickSubscription
 * @property {string} subscriptionId
 * @property {() => Promise<void>} unsubscribe
 */

/**
 * Subscribe to live ticks for one symbol.
 * @param {DerivConnection} client
 * @param {string} symbol
 * @param {(tick: Tick) => void} onTick
 * @returns {Promise<TickSubscription>}
 */
export async function subscribeTicks(client, symbol, onTick) {
  const { subscriptionId } = await client.subscribe(
    buildTicksSubscribeRequest(symbol),
    (msg) => {
      const raw = msg.tick;
      if (!raw || typeof raw !== "object") return;
      const t = /** @type {Record<string, unknown>} */ (raw);
      if (typeof t.epoch !== "number" || typeof t.quote !== "number") return;
      onTick({ symbol, epoch: t.epoch, quote: t.quote });
    }
  );

  return {
    subscriptionId,
    async unsubscribe() {
      try {
        await client.request(buildForgetRequest(subscriptionId));
      } catch {
        // best-effort: connection may already be gone
      }
      client.dropSubscriptionLocal(subscriptionId);
    },
  };
}
