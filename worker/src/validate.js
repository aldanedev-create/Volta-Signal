// @ts-check

/**
 * Pure validator for the JSON body the browser sends to the Worker.
 * Returns either a normalized signal or a list of error strings.
 *
 * Deliberately strict: unknown fields are ignored, but every known
 * field must be present and well-formed. No field is trusted to be a
 * destination — the Worker only ever sends to its configured chat.
 *
 * @typedef {Object} ValidatedSignal
 * @property {string} id
 * @property {string} symbol
 * @property {string} displayName
 * @property {"RISE" | "FALL"} direction
 * @property {1 | 2 | 3 | 4 | 5} suggestedDurationMinutes
 * @property {number} candleTime Unix seconds — start of the decision candle.
 * @property {number} generatedAt Unix ms.
 * @property {number} close
 * @property {number | null} rsi
 * @property {number | null} emaFast
 * @property {number | null} emaSlow
 * @property {number | null} atr
 * @property {string} strategyVersion
 * @property {string[]} reasons
 *
 * @typedef {{ ok: true, value: ValidatedSignal }
 *         | { ok: false, errors: string[] }} ValidationResult
 */

/**
 * @param {unknown} input
 * @returns {ValidationResult}
 */
export function validateSignal(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: ["body must be an object"] };
  }
  const o = /** @type {Record<string, unknown>} */ (input);
  /** @type {string[]} */
  const errors = [];

  // --- Required string fields ---
  const id = requireString(o.id, "id", 1, 128, errors);
  const symbol = requireString(o.symbol, "symbol", 1, 32, errors);
  const displayName = requireString(o.displayName, "displayName", 1, 64, errors);
  const strategyVersion = requireString(o.strategyVersion, "strategyVersion", 1, 32, errors);

  // --- Direction: only RISE or FALL are accepted (WAIT is not notified) ---
  const direction = o.direction;
  if (direction !== "RISE" && direction !== "FALL") {
    errors.push("direction must be RISE or FALL");
  }

  // --- Duration: integer 1..5 ---
  const dur = o.suggestedDurationMinutes;
  if (!Number.isInteger(dur) || /** @type {number} */ (dur) < 1 || /** @type {number} */ (dur) > 5) {
    errors.push("suggestedDurationMinutes must be an integer 1-5");
  }

  // --- Numeric fields ---
  const candleTime = requireNumber(o.candleTime, "candleTime", errors);
  const generatedAt = requireNumber(o.generatedAt, "generatedAt", errors);
  const close = requireNumber(o.close, "close", errors);

  // --- Optional numeric fields: must be null or a finite number ---
  const rsi = optionalNumber(o.rsi, "rsi", errors);
  const emaFast = optionalNumber(o.emaFast, "emaFast", errors);
  const emaSlow = optionalNumber(o.emaSlow, "emaSlow", errors);
  const atr = optionalNumber(o.atr, "atr", errors);

  // --- reasons: array of short strings ---
  /** @type {string[]} */
  const reasons = [];
  if (!Array.isArray(o.reasons)) {
    errors.push("reasons must be an array");
  } else {
    for (const r of o.reasons) {
      if (typeof r !== "string") {
        errors.push("reasons entries must be strings");
        break;
      }
      if (r.length > 200) {
        errors.push("reason string too long");
        break;
      }
      reasons.push(r);
    }
    if (reasons.length > 10) {
      errors.push("too many reasons (max 10)");
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      id: /** @type {string} */ (id),
      symbol: /** @type {string} */ (symbol),
      displayName: /** @type {string} */ (displayName),
      direction: /** @type {"RISE" | "FALL"} */ (direction),
      suggestedDurationMinutes: /** @type {1 | 2 | 3 | 4 | 5} */ (dur),
      candleTime: /** @type {number} */ (candleTime),
      generatedAt: /** @type {number} */ (generatedAt),
      close: /** @type {number} */ (close),
      rsi,
      emaFast,
      emaSlow,
      atr,
      strategyVersion: /** @type {string} */ (strategyVersion),
      reasons,
    },
  };
}

/**
 * @param {unknown} v
 * @param {string} name
 * @param {number} min
 * @param {number} max
 * @param {string[]} errors
 * @returns {string | null}
 */
function requireString(v, name, min, max, errors) {
  if (typeof v !== "string") {
    errors.push(`${name} must be a string`);
    return null;
  }
  if (v.length < min || v.length > max) {
    errors.push(`${name} length must be ${min}-${max}`);
    return null;
  }
  return v;
}

/**
 * @param {unknown} v
 * @param {string} name
 * @param {string[]} errors
 * @returns {number | null}
 */
function requireNumber(v, name, errors) {
  if (typeof v !== "number" || !Number.isFinite(v)) {
    errors.push(`${name} must be a finite number`);
    return null;
  }
  return v;
}

/**
 * @param {unknown} v
 * @param {string} name
 * @param {string[]} errors
 * @returns {number | null}
 */
function optionalNumber(v, name, errors) {
  if (v == null) return null;
  if (typeof v !== "number" || !Number.isFinite(v)) {
    errors.push(`${name} must be null or a finite number`);
    return null;
  }
  return v;
}
