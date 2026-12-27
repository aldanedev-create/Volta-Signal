// @ts-check

/**
 * Browser-side delivery client. POSTs the signal to the Cloudflare
 * Worker, which holds the bot token and chat id. Never touches any
 * credential itself.
 */

/**
 * @typedef {{ ok: true } | { ok: false, error: string, status?: number }} NotifyResult
 */

/**
 * POST a signal to the Worker.
 *
 * Contract: never throws. Always resolves with a structured result so
 * the caller can record deliveryStatus without wrapping in try/catch.
 *
 * @param {string} endpoint Full Worker URL, e.g. https://volta-notifier.<acct>.workers.dev/signal
 * @param {import("../strategy/signal-types.js").Signal} signal
 * @param {{ fetch?: typeof fetch, timeoutMs?: number }} [opts]
 * @returns {Promise<NotifyResult>}
 */
export async function notifyTelegram(endpoint, signal, opts = {}) {
  if (typeof endpoint !== "string" || endpoint.length === 0) {
    return { ok: false, error: "endpoint not configured" };
  }
  const fetchFn = opts.fetch ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 10_000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(signal),
      credentials: "omit",
      signal: controller.signal,
    });

    if (!response.ok) {
      let error = `HTTP ${response.status}`;
      try {
        const body = await response.json();
        if (body && typeof body === "object" && typeof body.error === "string") {
          error = body.error;
        }
      } catch {
        // Non-JSON error body — keep the HTTP status fallback.
      }
      return { ok: false, error, status: response.status };
    }
    return { ok: true };
  } catch (err) {
    const name =
      err != null && typeof err === "object" && "name" in err
        ? /** @type {{ name?: unknown }} */ (err).name
        : null;
    if (name === "AbortError") {
      return { ok: false, error: "timeout" };
    }
    return { ok: false, error: "network error" };
  } finally {
    clearTimeout(timer);
  }
}
