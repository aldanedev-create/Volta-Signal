// @ts-check

import { buildActiveSymbolsRequest } from "./requests.js";

/** @typedef {import("./connection.js").DerivConnection} DerivConnection */

/**
 * @typedef {Object} ActiveSymbol
 * @property {string} symbol Normalized identifier (from underlying_symbol).
 * @property {string} displayName Human-readable name.
 * @property {string} market
 * @property {boolean} exchangeIsOpen
 * @property {number | null} pipSize Decimal precision hint for prices.
 */

/**
 * Request the current active symbols and normalize the response.
 * Returns pip_size when present so the UI can format prices accurately.
 *
 * @param {DerivConnection} client
 * @returns {Promise<ActiveSymbol[]>}
 */
export async function requestActiveSymbols(client) {
  const response = await client.request(buildActiveSymbolsRequest());
  const list = response.active_symbols;
  if (!Array.isArray(list)) {
    throw new Error("active_symbols missing in response");
  }

  /** @type {ActiveSymbol[]} */
  const normalized = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const o = /** @type {Record<string, unknown>} */ (item);

    const symbol =
      typeof o.underlying_symbol === "string"
        ? o.underlying_symbol
        : typeof o.symbol === "string"
          ? o.symbol
          : null;
    const displayName =
      typeof o.underlying_symbol_name === "string"
        ? o.underlying_symbol_name
        : typeof o.display_name === "string"
          ? o.display_name
          : null;

    if (!symbol || !displayName) continue;

    const pipSize =
      typeof o.pip_size === "number" && Number.isFinite(o.pip_size)
        ? o.pip_size
        : null;

    normalized.push({
      symbol,
      displayName,
      market: typeof o.market === "string" ? o.market : "",
      exchangeIsOpen: o.exchange_is_open === 1,
      pipSize,
    });
  }
  return normalized;
}

/**
 * Filter to the candidate list. Missing candidates are simply absent.
 *
 * @param {ActiveSymbol[]} symbols
 * @param {string[]} candidateSymbols
 * @returns {ActiveSymbol[]}
 */
export function pickCandidates(symbols, candidateSymbols) {
  const candidates = new Set(candidateSymbols);
  return symbols.filter((s) => candidates.has(s.symbol));
}
