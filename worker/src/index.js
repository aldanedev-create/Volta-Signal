// @ts-check

import { validateSignal } from "./validate.js";
import { formatTelegramMessage } from "./format.js";
import { RateLimiter, DedupStore } from "./limits.js";

// Best-effort, per-isolate. See limits.js for the tradeoffs.
const limiter = new RateLimiter({ windowMs: 60_000, limit: 10 });
const dedup = new DedupStore({ ttlMs: 5 * 60_000 });

const MAX_BODY_BYTES = 4096;

export default {
  /**
   * @param {Request} request
   * @param {Record<string, unknown>} env
   * @returns {Promise<Response>}
   */
  async fetch(request, env) {
    const url = new URL(request.url);

    const allowedOriginRaw = env.ALLOWED_ORIGIN;
    const allowedOrigin = typeof allowedOriginRaw === "string" ? allowedOriginRaw : "";
    if (!allowedOrigin) return json({ error: "server misconfigured" }, 500, null);

    // CORS preflight — the browser sends this before the real POST when
    // content-type is application/json.
    if (request.method === "OPTIONS") {
      const origin = request.headers.get("origin");
      if (origin !== allowedOrigin) {
        return new Response(null, { status: 204 });
      }
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": allowedOrigin,
          "access-control-allow-methods": "POST, OPTIONS",
          "access-control-allow-headers": "content-type",
          "access-control-max-age": "86400",
        },
      });
    }

    if (request.method !== "POST") return json({ error: "method not allowed" }, 405, allowedOrigin);
    if (url.pathname !== "/signal") return json({ error: "not found" }, 404, allowedOrigin);

    if (request.headers.get("origin") !== allowedOrigin) {
      // Do not echo ACAO on a rejected origin — the browser shouldn't
      // expose the response body to the caller.
      return json({ error: "forbidden" }, 403, null);
    }

    const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
    if (!contentType.startsWith("application/json")) {
      return json({ error: "unsupported content type" }, 415, allowedOrigin);
    }

    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (contentLength > MAX_BODY_BYTES) {
      return json({ error: "payload too large" }, 413, allowedOrigin);
    }

    const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
    const rate = limiter.check(ip);
    if (!rate.ok) {
      return json(
        {
          error: "rate limited",
          retryAfterSeconds: Math.ceil(rate.retryAfterMs / 1000),
        },
        429,
        allowedOrigin
      );
    }

    /** @type {unknown} */
    let body;
    try {
      const text = await request.text();
      if (text.length > MAX_BODY_BYTES) {
        return json({ error: "payload too large" }, 413, allowedOrigin);
      }
      body = JSON.parse(text);
    } catch {
      return json({ error: "invalid json" }, 400, allowedOrigin);
    }

    const validated = validateSignal(body);
    if (!validated.ok) {
      return json({ error: "invalid payload", details: validated.errors }, 400, allowedOrigin);
    }
    const signal = validated.value;

    if (!dedup.seen(signal.id)) {
      return json({ ok: true, dedup: true }, 200, allowedOrigin);
    }

    const botTokenRaw = env.TELEGRAM_BOT_TOKEN;
    const chatIdRaw = env.TELEGRAM_CHAT_ID;
    if (typeof botTokenRaw !== "string" || !botTokenRaw) {
      return json({ error: "server misconfigured" }, 500, allowedOrigin);
    }
    if (typeof chatIdRaw !== "string" || !chatIdRaw) {
      return json({ error: "server misconfigured" }, 500, allowedOrigin);
    }

    const messageText = formatTelegramMessage(signal);
    const tgUrl = `https://api.telegram.org/bot${botTokenRaw}/sendMessage`;

    let tgRes;
    try {
      tgRes = await fetch(tgUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: chatIdRaw,
          text: messageText,
          disable_web_page_preview: true,
        }),
      });
    } catch {
      return json({ error: "upstream unreachable" }, 502, allowedOrigin);
    }

    if (!tgRes.ok) {
      return json({ error: "upstream error", status: tgRes.status }, 502, allowedOrigin);
    }

    return json({ ok: true, delivered: true }, 200, allowedOrigin);
  },
};

/**
 * @param {Record<string, unknown>} body
 * @param {number} status
 * @param {string | null} corsOrigin
 * @returns {Response}
 */
function json(body, status, corsOrigin) {
  /** @type {Record<string, string>} */
  const headers = { "content-type": "application/json" };
  if (corsOrigin) headers["access-control-allow-origin"] = corsOrigin;
  return new Response(JSON.stringify(body), { status, headers });
}
