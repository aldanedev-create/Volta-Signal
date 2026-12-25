// @ts-check

/** @typedef {import("../strategy/signal-types.js").Signal} Signal */

const STORAGE_KEY = "volta-signal-history";
const MAX_ENTRIES = 200;

/**
 * @returns {Signal[]}
 */
export function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return /** @type {Signal[]} */ (parsed);
  } catch {
    return [];
  }
}

/**
 * @param {Signal[]} signals
 */
export function saveHistory(signals) {
  try {
    const trimmed = signals.slice(-MAX_ENTRIES);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // localStorage may be unavailable (private mode, quota); ignore.
  }
}

/**
 * @param {Signal} signal
 * @param {Signal[]} history
 * @returns {Signal[]}
 */
export function appendSignal(signal, history) {
  const next = [...history, signal];
  return next.length > MAX_ENTRIES ? next.slice(-MAX_ENTRIES) : next;
}

export function clearHistory() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
