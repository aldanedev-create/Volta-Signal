// @ts-check

/**
 * Tracks per-symbol unsubscribe callbacks.
 *
 * - `add` replaces any existing subscription for the same symbol
 *   (unsubscribing the old one).
 * - `dropAll` forgets everything WITHOUT unsubscribing — used on
 *   disconnect, when the connection is dead and unsubscribe requests
 *   would fail.
 * - `clearAll` unsubscribes then forgets — used on graceful stop.
 */
export class SubscriptionManager {
  /** @type {Map<string, () => Promise<void>>} */
  #map = new Map();

  /**
   * @param {string} symbol
   * @param {() => Promise<void>} unsubscribe
   */
  async add(symbol, unsubscribe) {
    const existing = this.#map.get(symbol);
    if (existing) {
      try {
        await existing();
      } catch {
        // ignore — old subscription may already be dead
      }
    }
    this.#map.set(symbol, unsubscribe);
  }

  /** @param {string} symbol */
  has(symbol) {
    return this.#map.has(symbol);
  }

  size() {
    return this.#map.size;
  }

  /** Forget everything without calling unsubscribe. */
  dropAll() {
    this.#map.clear();
  }

  /** Unsubscribe every tracked subscription, then forget everything. */
  async clearAll() {
    for (const unsub of this.#map.values()) {
      try {
        await unsub();
      } catch {
        // ignore
      }
    }
    this.#map.clear();
  }
}
