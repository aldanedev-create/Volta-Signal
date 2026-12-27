// @ts-check

import { createLogger } from "../utils/logger.js";

/**
 * @typedef {"connecting" | "connected" | "reconnecting" | "disconnected"} ConnectionStatus
 * @typedef {(status: ConnectionStatus) => void} StatusListener
 * @typedef {(msg: Record<string, unknown>) => void} MessageHandler
 *
 * @typedef {Object} PendingEntry
 * @property {(value: Record<string, unknown>) => void} resolve
 * @property {(reason: Error) => void} reject
 * @property {number} timeoutId
 */

const log = createLogger("deriv-connection");

export class DerivConnection {
  /** @type {WebSocket | null} */
  #ws = null;
  /** @type {ConnectionStatus} */
  #status = "disconnected";
  /** @type {string} */
  #endpoint;
  /** @type {Map<number, PendingEntry>} */
  #pending = new Map();
  /** @type {Map<string, Set<MessageHandler>>} */
  #subscriptions = new Map();
  /** @type {Map<number, MessageHandler>} */
  #subscriptionHandlers = new Map();
  /** @type {Set<StatusListener>} */
  #statusListeners = new Set();
  /** @type {number} */
  #reconnectAttempts = 0;
  /** @type {number | null} */
  #reconnectTimer = null;
  /** @type {boolean} */
  #intentionalClose = false;

  /** @param {string} endpoint */
  constructor(endpoint) {
    this.#endpoint = endpoint;
  }

  /** @returns {ConnectionStatus} */
  get status() {
    return this.#status;
  }

  /**
   * @param {StatusListener} listener
   * @returns {() => void}
   */
  onStatus(listener) {
    this.#statusListeners.add(listener);
    return () => {
      this.#statusListeners.delete(listener);
    };
  }

  /** @param {ConnectionStatus} status */
  #setStatus(status) {
    if (this.#status === status) return;
    this.#status = status;
    for (const listener of this.#statusListeners) {
      try {
        listener(status);
      } catch (err) {
        log.error("status listener threw", err);
      }
    }
  }

  /**
   * Open the WebSocket. Resolves once the socket is open.
   * @returns {Promise<void>}
   */
  connect() {
    this.#intentionalClose = false;
    return new Promise((resolve, reject) => {
      if (this.#ws && this.#ws.readyState === WebSocket.OPEN) {
        resolve();
        return;
      }

      this.#setStatus(this.#reconnectAttempts > 0 ? "reconnecting" : "connecting");
      const ws = new WebSocket(this.#endpoint);
      this.#ws = ws;

      let settled = false;

      ws.addEventListener("open", () => {
        settled = true;
        log.info("connected");
        this.#reconnectAttempts = 0;
        this.#setStatus("connected");
        resolve();
      });

      ws.addEventListener("message", (ev) => {
        this.#handleMessage(ev);
      });

      ws.addEventListener("error", () => {
        log.warn("socket error");
      });

      ws.addEventListener("close", (ev) => {
        log.warn("socket closed", ev.code, ev.reason);
        const wasConnecting = !settled;
        this.#handleClose();
        if (wasConnecting) {
          reject(new Error("WebSocket closed before open"));
        }
      });
    });
  }

  disconnect() {
    this.#intentionalClose = true;
    if (this.#reconnectTimer != null) {
      clearTimeout(this.#reconnectTimer);
      this.#reconnectTimer = null;
    }
    if (this.#ws) {
      try {
        this.#ws.close(1000, "client disconnect");
      } catch {
        // ignore
      }
      this.#ws = null;
    }
    this.#subscriptions.clear();
    this.#subscriptionHandlers.clear();
    this.#setStatus("disconnected");
    this.#rejectAllPending(new Error("Connection closed"));
  }

  /** @param {MessageEvent} ev */
  #handleMessage(ev) {
    if (typeof ev.data !== "string") return;

    /** @type {unknown} */
    let parsed;
    try {
      parsed = JSON.parse(ev.data);
    } catch (err) {
      log.error("bad json from server", err);
      return;
    }
    if (!parsed || typeof parsed !== "object") return;
    const msg = /** @type {Record<string, unknown>} */ (parsed);

    if (msg.error) {
      log.error("deriv error", msg.error);
      if (typeof msg.req_id === "number" && this.#pending.has(msg.req_id)) {
        const entry = this.#pending.get(msg.req_id);
        this.#pending.delete(msg.req_id);
        if (entry) {
          clearTimeout(entry.timeoutId);
          entry.reject(new Error(`Deriv error: ${JSON.stringify(msg.error)}`));
        }
      }
      return;
    }

    if (typeof msg.req_id === "number" && this.#pending.has(msg.req_id)) {
      const entry = this.#pending.get(msg.req_id);
      this.#pending.delete(msg.req_id);
      if (entry) {
        clearTimeout(entry.timeoutId);
        entry.resolve(msg);
      }
      return;
    }

    const sub = msg.subscription;
    if (sub && typeof sub === "object") {
      const id = /** @type {Record<string, unknown>} */ (sub).id;
      if (typeof id === "string") {
        const handlers = this.#subscriptions.get(id);
        if (handlers) {
          for (const handler of handlers) {
            try {
              handler(msg);
            } catch (err) {
              log.error("subscription handler threw", err);
            }
          }
          return;
        }
      }
    }

    log.warn("unhandled message", { msg_type: msg.msg_type });
  }

  #handleClose() {
    this.#ws = null;
    // Old subscription IDs are invalid on the new socket — discard the
    // client-side maps so reconnect starts clean.
    this.#subscriptions.clear();
    this.#subscriptionHandlers.clear();
    this.#rejectAllPending(new Error("Socket closed"));
    if (this.#intentionalClose) {
      this.#setStatus("disconnected");
      return;
    }
    this.#scheduleReconnect();
  }

  #scheduleReconnect() {
    this.#setStatus("reconnecting");
    const base = 1000;
    const cap = 30000;
    const delay = Math.min(cap, base * Math.pow(2, this.#reconnectAttempts));
    const jitter = Math.random() * 0.3 * delay;
    const total = delay + jitter;
    this.#reconnectAttempts += 1;
    log.info(
      `reconnecting in ${Math.round(total)}ms (attempt ${this.#reconnectAttempts})`
    );
    this.#reconnectTimer = setTimeout(() => {
      this.#reconnectTimer = null;
      this.connect().catch((err) => log.error("reconnect failed", err));
    }, total);
  }

  /** @param {Error} err */
  #rejectAllPending(err) {
    for (const [, entry] of this.#pending) {
      clearTimeout(entry.timeoutId);
      entry.reject(err);
    }
    this.#pending.clear();
  }

  /**
   * Send a request and wait for the matching response.
   * @param {Record<string, unknown> & { req_id: number }} request
   * @param {number} [timeoutMs]
   * @returns {Promise<Record<string, unknown>>}
   */
  request(request, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      if (!this.#ws || this.#ws.readyState !== WebSocket.OPEN) {
        reject(new Error("WebSocket not connected"));
        return;
      }
      const reqId = request.req_id;
      const timeoutId = setTimeout(() => {
        this.#pending.delete(reqId);
        reject(new Error(`Request ${reqId} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      this.#pending.set(reqId, { resolve, reject, timeoutId });
      try {
        this.#ws.send(JSON.stringify(request));
      } catch (err) {
        this.#pending.delete(reqId);
        clearTimeout(timeoutId);
        reject(/** @type {Error} */ (err));
      }
    });
  }

  /**
   * Subscribe. Resolves with the subscription id from the initial response.
   * Subsequent messages carrying that subscription id go to `handler`.
   * @param {Record<string, unknown> & { req_id: number }} request
   * @param {MessageHandler} handler
   * @returns {Promise<{ subscriptionId: string, initial: Record<string, unknown> }>}
   */
  async subscribe(request, handler) {
    this.#subscriptionHandlers.set(request.req_id, handler);
    try {
      const initial = await this.request(request);
      const sub = initial.subscription;
      if (!sub || typeof sub !== "object") {
        throw new Error("subscription missing in response");
      }
      const id = /** @type {Record<string, unknown>} */ (sub).id;
      if (typeof id !== "string") {
        throw new Error("subscription id missing in response");
      }
      this.#subscriptions.set(id, new Set([handler]));
      this.#subscriptionHandlers.delete(request.req_id);
      return { subscriptionId: id, initial };
    } catch (err) {
      this.#subscriptionHandlers.delete(request.req_id);
      throw err;
    }
  }

  /** @param {string} subscriptionId */
  dropSubscriptionLocal(subscriptionId) {
    this.#subscriptions.delete(subscriptionId);
  }
}
