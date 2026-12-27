// @ts-check

/**
 * Monotonic session IDs. Async work captured in a closure checks
 * `isCurrent(session)` to decide whether to apply state changes or bail.
 *
 * Stop/reconnect flows bump the session — all in-flight work from the
 * previous session becomes a no-op.
 */
export class SessionTracker {
  /** @type {number} */
  #current = 0;

  /** @returns {number} New session id; invalidates the previous one. */
  next() {
    this.#current += 1;
    return this.#current;
  }

  /** @returns {number} */
  getCurrent() {
    return this.#current;
  }

  /** @param {number} id */
  isCurrent(id) {
    return id === this.#current;
  }
}
