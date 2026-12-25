// @ts-check

import { nextReqId } from "../utils/ids.js";

// Documented granularity values for Deriv tick-history candle mode.
export const SUPPORTED_GRANULARITIES = [60, 120, 180, 300];

/**
 * @param {number} granularity
 * @returns {void}
 */
function assertGranularity(granularity) {
  if (!SUPPORTED_GRANULARITIES.includes(granularity)) {
    throw new Error(`Unsupported granularity: ${granularity}`);
  }
}

/**
 * @returns {{ active_symbols: "brief", req_id: number }}
 */
export function buildActiveSymbolsRequest() {
  return {
    active_symbols: "brief",
    req_id: nextReqId(),
  };
}

/**
 * @param {string} symbol
 * @param {number} granularity
 * @param {number} count
 */
export function buildCandlesHistoryRequest(symbol, granularity, count) {
  if (typeof symbol !== "string" || symbol.length === 0) {
    throw new Error("symbol required");
  }
  assertGranularity(granularity);
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error("count must be a positive integer");
  }
  return {
    ticks_history: symbol,
    adjust_start_time: 1,
    count,
    end: "latest",
    granularity,
    style: "candles",
    req_id: nextReqId(),
  };
}

/**
 * @param {string} symbol
 */
export function buildTicksSubscribeRequest(symbol) {
  if (typeof symbol !== "string" || symbol.length === 0) {
    throw new Error("symbol required");
  }
  return {
    ticks: symbol,
    subscribe: 1,
    req_id: nextReqId(),
  };
}

/**
 * @param {string} subscriptionId
 */
export function buildForgetRequest(subscriptionId) {
  if (typeof subscriptionId !== "string" || subscriptionId.length === 0) {
    throw new Error("subscriptionId required");
  }
  return {
    forget: subscriptionId,
    req_id: nextReqId(),
  };
}
