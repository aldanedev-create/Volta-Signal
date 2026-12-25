// @ts-check

import { buildActiveSymbolsRequest } from "./requests.js";

/** @typedef {import("./connection.js").DerivConnection} DerivConnection */

/**
 * @typedef {Object} ActiveSymbol
 * @property {string} symbol Normalized identifier (from underlying_symbol).
 * @property {string} displayName Human-readable name.
 * @property {string} market
 * @property {boolean} exchangeIsOpen
 */

/**
 * Request the current active symbols and normalize the response.
 *
 * The current public endpoint (api.derivws.com) returns
 * `underlying_symbol` / `underlying_symbol_name`; older payloads used
 * `symbol` / `display_name`. Both are accepted so the parser survives
 * either shape. Unknown / malformed entries are skipped.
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

    normalized.push({
      symbol,
      displayName,
      market: typeof o.market === "string" ? o.market : "",
      exchangeIsOpen: o.exchange_is_open === 1,
    });
  }
  return normalized;
}

/**
 * Filter to the candidate list. Missing candidates are simply absent;
 * this never throws.
 *
 * @param {ActiveSymbol[]} symbols
 * @param {string[]} candidateSymbols
 * @returns {ActiveSymbol[]}
 */
export function pickCandidates(symbols, candidateSymbols) {
  const candidates = new Set(candidateSymbols);
  return symbols.filter((s) => candidates.has(s.symbol));
}
