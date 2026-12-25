// @ts-check

const PREFIX = "[volta]";

/**
 * Strip token-shaped strings from log values.
 * @param {unknown} value
 * @returns {unknown}
 */
function redact(value) {
  if (typeof value !== "string") return value;
  return value
    .replace(/bot\d+:[A-Za-z0-9_-]+/g, "bot<redacted>")
    .replace(/([?&](?:token|api_key|key)=)[^&\s]+/gi, "$1<redacted>")
    .replace(/chat_id=\d+/g, "chat_id=<redacted>");
}

/**
 * @param {string} scope
 */
export function createLogger(scope) {
  const tag = `${PREFIX}[${scope}]`;
  return {
    /** @param {...unknown} args */
    info(...args) {
      console.log(tag, ...args.map(redact));
    },
    /** @param {...unknown} args */
    warn(...args) {
      console.warn(tag, ...args.map(redact));
    },
    /** @param {...unknown} args */
    error(...args) {
      console.error(tag, ...args.map(redact));
    },
  };
}
