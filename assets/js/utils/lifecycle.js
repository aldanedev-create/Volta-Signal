// @ts-check

/**
 * Run `startFn`, and if it rejects, call `connection.disconnect()` before
 * re-throwing. Prevents the worker from leaving a socket open after a
 * failed startup (which would keep auto-reconnecting).
 *
 * @template T
 * @param {{ disconnect: () => void }} connection
 * @param {() => Promise<T>} startFn
 * @returns {Promise<T>}
 */
export async function guardedStart(connection, startFn) {
  try {
    return await startFn();
  } catch (err) {
    try {
      connection.disconnect();
    } catch {
      // best-effort
    }
    throw err;
  }
}
