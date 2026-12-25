// @ts-check

const STORAGE_KEY = "volta-signal-preferences";

/**
 * @typedef {Object} Preferences
 * @property {string[]} enabledSymbols
 * @property {number} rsiPeriod
 * @property {number} emaFastPeriod
 * @property {number} emaSlowPeriod
 * @property {number} atrPeriod
 * @property {number} perAssetCooldownSeconds
 * @property {boolean} telegramEnabled
 * @property {string} notificationEndpoint
 */

/**
 * @returns {Preferences}
 */
export function defaultPreferences() {
  return {
    enabledSymbols: [],
    rsiPeriod: 14,
    emaFastPeriod: 9,
    emaSlowPeriod: 21,
    atrPeriod: 14,
    perAssetCooldownSeconds: 60,
    telegramEnabled: false,
    notificationEndpoint: "",
  };
}

/**
 * @returns {Preferences}
 */
export function loadPreferences() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultPreferences();
    /** @type {Partial<Preferences>} */
    const parsed = JSON.parse(raw);
    return { ...defaultPreferences(), ...parsed };
  } catch {
    return defaultPreferences();
  }
}

/**
 * @param {Preferences} prefs
 * @returns {void}
 */
export function savePreferences(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // localStorage may be unavailable; ignore.
  }
}
