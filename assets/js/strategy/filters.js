// @ts-check

/** @typedef {import("./signal-types.js").FilterResult} FilterResult */
/** @typedef {import("./signal-types.js").SignalStrategyConfig} SignalStrategyConfig */

/**
 * Volatility band check on ATR/close.
 *
 * @param {number | null | undefined} atrNormalized
 * @param {Pick<SignalStrategyConfig, "atrMinNormalized" | "atrMaxNormalized">} config
 * @returns {FilterResult}
 */
export function checkVolatility(atrNormalized, config) {
  if (atrNormalized == null || !Number.isFinite(atrNormalized)) {
    return { ok: false, reason: "volatility unavailable" };
  }
  if (atrNormalized < config.atrMinNormalized) {
    return {
      ok: false,
      reason: `ATR/close ${atrNormalized.toFixed(5)} below minimum ${config.atrMinNormalized}`,
    };
  }
  if (atrNormalized > config.atrMaxNormalized) {
    return {
      ok: false,
      reason: `ATR/close ${atrNormalized.toFixed(5)} above maximum ${config.atrMaxNormalized}`,
    };
  }
  return { ok: true };
}

/**
 * Cooldown check — caller tracks lastSignalAt per symbol.
 *
 * @param {number | null | undefined} lastSignalAt Unix ms.
 * @param {number} now Unix ms.
 * @param {number} cooldownMs
 * @returns {{ ok: true } | { ok: false; reason: string; remainingSeconds: number }}
 */
export function checkCooldown(lastSignalAt, now, cooldownMs) {
  if (lastSignalAt == null) return { ok: true };
  const elapsed = now - lastSignalAt;
  if (elapsed >= cooldownMs) return { ok: true };
  const remainingSeconds = Math.ceil((cooldownMs - elapsed) / 1000);
  return {
    ok: false,
    reason: `cooldown active (${remainingSeconds}s remaining)`,
    remainingSeconds,
  };
}

/**
 * Stale-data check.
 *
 * @param {number | null | undefined} lastUpdateAt Unix ms.
 * @param {number} now Unix ms.
 * @param {number} thresholdMs
 * @returns {{ ok: true } | { ok: false; reason: string }}
 */
export function checkStale(lastUpdateAt, now, thresholdMs) {
  if (lastUpdateAt == null) return { ok: true }; // caller may not have a timestamp yet
  const age = now - lastUpdateAt;
  if (age > thresholdMs) {
    return {
      ok: false,
      reason: `data is stale (${Math.round(age / 1000)}s old)`,
    };
  }
  return { ok: true };
}
