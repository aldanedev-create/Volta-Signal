// Usage: node scripts/fetch-fixtures.js <symbol> [count=500]
// Fetches 1-minute candles from Deriv's public WS and saves to
// tests/fixtures/<symbol>-1m.json. Requires Node 22+ (global WebSocket).
import fs from "node:fs";
import path from "node:path";

const [symbol = "R_75", countStr = "500"] = process.argv.slice(2);
const count = parseInt(countStr, 10);
if (!Number.isInteger(count) || count <= 0) {
  console.error("Usage: node scripts/fetch-fixtures.js <symbol> <count>");
  process.exit(1);
}

const endpoint = "wss://api.derivws.com/trading/v1/options/ws/public";
const ws = new WebSocket(endpoint);

const timer = setTimeout(() => {
  console.error("Timed out waiting for response");
  try { ws.close(); } catch {}
  process.exit(1);
}, 15000);

ws.addEventListener("open", () => {
  console.log(`Connected. Requesting ${count} 1m candles for ${symbol}...`);
  ws.send(
    JSON.stringify({
      ticks_history: symbol,
      adjust_start_time: 1,
      count,
      end: "latest",
      granularity: 60,
      style: "candles",
      req_id: 1,
    })
  );
});

ws.addEventListener("message", (ev) => {
  let msg;
  try {
    msg = JSON.parse(ev.data);
  } catch {
    return;
  }
  if (msg.req_id !== 1) return;

  if (msg.error) {
    console.error("Deriv error:", msg.error);
    clearTimeout(timer);
    try { ws.close(); } catch {}
    process.exit(1);
  }

  if (!Array.isArray(msg.candles)) {
    console.error("Response had no candles array:", msg);
    clearTimeout(timer);
    try { ws.close(); } catch {}
    process.exit(1);
  }

  const out = {
    symbol,
    granularity: 60,
    fetchedAt: new Date().toISOString(),
    candles: msg.candles.map((c) => ({
      time: Number(c.epoch),
      open: Number(c.open),
      high: Number(c.high),
      low: Number(c.low),
      close: Number(c.close),
    })),
  };

  const dir = "tests/fixtures";
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${symbol}-1m.json`);
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  console.log(`Wrote ${out.candles.length} candles → ${file}`);
  clearTimeout(timer);
  try { ws.close(); } catch {}
});
