// @ts-check

/**
 * In-memory per-isolate rate limiter and dedup store.
 *
 * Both live in Worker memory, so they are best-effort: a new isolate
 * starts with fresh state, and different isolates don't share state.
 * For a personal-scale tool this is adequate. Durable storage (KV or a
 * Durable Object) is the upgrade path if abuse ever becomes a concern.
 */

export class RateLimiter {
  /** @type {Map<string, number[]>} */
  #events = new Map();
  /** @type {number} */
  #windowMs;
  /** @type {number} */
  #limit;

  /** @param {{ windowMs: number, limit: number }} opts */
  constructor({ windowMs, limit }) {
    this.#windowMs = windowMs;
    this.#limit = limit;
  }

  /**
   * @param {string} key
   * @param {number} [now]
   * @returns {{ ok: true } | { ok: false, retryAfterMs: number }}
   */
  check(key, now = Date.now()) {
    const cutoff = now - this.#windowMs;
    const previous = this.#events.get(key) ?? [];
    const fresh = previous.filter((t) => t > cutoff);
    if (fresh.length >= this.#limit) {
      const oldest = fresh[0];
      return {
        ok: false,
        retryAfterMs: Math.max(0, oldest + this.#windowMs - now),
      };
    }
    fresh.push(now);
    this.#events.set(key, fresh);
    return { ok: true };
  }
}

export class DedupStore {
  /** @type {Map<string, number>} */
  #seen = new Map();
  /** @type {number} */
  #ttlMs;

  /** @param {{ ttlMs: number }} opts */
  constructor({ ttlMs }) {
    this.#ttlMs = ttlMs;
  }

  /**
   * Returns true if this key is new (or its previous entry expired).
   * Returns false if it was seen within the TTL window.
   *
   * @param {string} key
   * @param {number} [now]
   * @returns {boolean}
   */
  seen(key, now = Date.now()) {
    const expiresAt = this.#seen.get(key);
    if (expiresAt != null && expiresAt > now) return false;
    this.#seen.set(key, now + this.#ttlMs);
    return true;
  }

  /** @param {number} [now] */
  prune(now = Date.now()) {
    for (const [k, exp] of this.#seen) {
      if (exp <= now) this.#seen.delete(k);
    }
  }
}
