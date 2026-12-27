# Volta Signal

A single-page, browser-based Deriv market-monitoring application that calculates RSI, EMA, and ATR on completed 1-minute candles and delivers qualified Rise/Fall signals to a private Telegram chat through a Cloudflare Worker.

[Launch Volta Signal Live App](https://aldanedev-create.github.io/Volta-Signal/)


**V1 is complete. It is a signal assistant — not an auto-trader.** It does not place trades, read account state, or predict outcomes.

> **Strategy status: no demonstrable edge.** A 6-symbol, 2,757-signal backtest lands in the 48%–52% coin-flip range. See [Backtest results](#backtest-results) before relying on any signal.

---

## Demo

_Recorded with simulated market data and a mocked Telegram Worker. Signals shown are not real results._

![Volta Signal dashboard with live monitoring](docs/media/volta-dashboard.gif)

### Switching charts

![Switching the chart between assets](docs/media/volta-charts.gif)

### Signals and history

![Signal detail and signal history](docs/media/volta-signals.gif)

### Mobile

<img src="docs/media/volta-mobile.gif" alt="Volta Signal on a phone screen" width="330">

---

## What's built

| Area | Status |
|------|--------|
| Deriv WebSocket client (active symbols, candle history, live ticks, reconnect) | ✅ |
| Indicators (EMA 9/21, Wilder RSI 14, Wilder ATR 14) | ✅ |
| Signal engine (RISE/FALL/WAIT on completed candles, dedup, cooldown) | ✅ |
| Chart (Lightweight Charts candlestick + EMA overlays) | ✅ |
| Signal detail + bounded local history (200 entries) | ✅ |
| Cloudflare Worker Telegram gateway (validation, rate limit, dedup, CORS) | ✅ |
| Browser-side delivery client (no credentials in the browser) | ✅ |
| Backtest harness (replay, outcomes, per-group report) | ✅ |
| 118 unit tests, `tsc --noEmit` clean | ✅ |
| Public deployment (GitHub Pages + Cloudflare Worker) | ✅ |

---

## Quick start (local development)

```bash
# 1. Serve the frontend
python3 -m http.server 8000

# 2. Open the page in a browser
#    http://localhost:8000

# 3. Type-check
npx tsc --noEmit

# 4. Run tests
npm test
```

Do not open `index.html` with `file://` — native ES modules and the Deriv WebSocket require HTTP.

To receive Telegram notifications locally, the Worker's `ALLOWED_ORIGIN` must match the origin the browser is on. In Codespaces this is `https://<codespace-name>-8000.<domain>`; on a laptop it is `http://localhost:8000`. See [Configuration](#configuration).

---

## Deployment

Two independent deployments.

### Frontend — GitHub Pages

1. Repository settings → **Pages** → **Source**: `main` branch, `/ (root)`
2. Push to `main`. GitHub redeploys automatically.
3. The site is served at `https://<username>.github.io/<repo>/`.

The browser `Origin` header is `scheme://host` only — paths are not included. For a project repo at `https://USER.github.io/Volta-Signal/`, the Origin the Worker sees is `https://USER.github.io`.

### Worker — Cloudflare Workers

One-time setup:

```bash
cd worker

# Secrets — via Cloudflare's secret store, never in Git
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID

# Non-secret config, in wrangler.toml
#   ALLOWED_ORIGIN = "https://USER.github.io"

npx wrangler deploy
```

Wrangler prints the deployed URL, e.g. `https://volta-signal-notifier.<account>.workers.dev`.

Add `/signal` to that URL and store it in `assets/js/config.js`:

```js
notificationEndpoint: "https://volta-signal-notifier.<account>.workers.dev/signal",
telegramEnabled: true,
```

The Worker URL is not a secret (see [docs/06-telegram-security-and-deployment.md](docs/06-telegram-security-and-deployment.md)). Only the bot token and chat id are secrets, and they live in Cloudflare's secret store — never in this repo or in the browser.

---

## Configuration

All non-secret defaults live in `assets/js/config.js`:

| Field | Default | Meaning |
|-------|---------|---------|
| `derivWsEndpoint` | `wss://api.derivws.com/trading/v1/options/ws/public` | Public market-data WS |
| `candleGranularity` | `60` | 1-minute candles |
| `warmupCandles` | `200` | Historical candles per symbol |
| `emaFastPeriod` / `emaSlowPeriod` | `9` / `21` | EMA parameters |
| `rsiPeriod` / `atrPeriod` | `14` / `14` | Wilder smoothing parameters |
| `rsiMomentumThresholdRise` / `Fall` | `55` / `45` | RSI entry band |
| `rsiOverboughtThreshold` / `OversoldThreshold` | `70` / `30` | RSI exclusion gates |
| `atrMinNormalized` / `atrMaxNormalized` | `0.0001` / `0.05` | ATR/close activity band |
| `cooldownSeconds` | `60` | Per-symbol min spacing between signals |
| `staleDataThresholdMs` | `5000` | Row marked DATA STALE after this idle time |
| `candidateSymbols` | `R_10 R_25 R_50 R_75 R_100 1HZ100V` | Preferred watchlist |
| `notificationEndpoint` | `""` | Worker URL + `/signal` |
| `telegramEnabled` | `false` | Feature flag |

Thresholds are initial hypotheses, not proven settings. Changing any of these creates a new strategy — treat it as such when comparing backtest results.

---

## Architecture

```
┌────────────────────── GitHub Pages (SPA) ───────────────────────┐
│                                                                 │
│  HTML + Bootstrap 5 + Alpine.js + native ES modules (no build)  │
│                                                                 │
│  DerivConnection ──► symbols / history / ticks / CandleStore   │
│         │                                                       │
│         ▼                                                       │
│  CandleStore ──► analyze() ──► evaluateSignal()                │
│         │                          │                            │
│         ▼                          ▼                            │
│  ChartController             emitSignal()                       │
│                                    │                            │
│                          notifyTelegram()                       │
└────────────────────────────────────┬────────────────────────────┘
                                     │ HTTPS POST (JSON, no token)
                                     ▼
┌────────────────────── Cloudflare Worker ────────────────────────┐
│  POST /signal                                                   │
│  Origin allowlist · strict schema · per-IP rate limit           │
│  Dedup by signal id · server-side formatting · sendMessage      │
└────────────────────────────────────┬────────────────────────────┘
                                     │
                                     ▼
                          Private Telegram chat
```

The browser never contains the Telegram token or chat id. Only the Worker URL is known client-side.

### Signal engine boundary

Indicators and strategy are pure modules — no DOM, no WebSocket, no Telegram. `evaluateSignal({ candles, config, context })` returns a fresh `Signal` from its inputs. `SignalTracker` holds per-symbol dedup key and cooldown timestamp; the caller keeps it current.

A signal is emitted only when the decision candle's interval has ended and the evaluation ran on `candles.slice(0, -1)` (the decision candle is the last one in the slice). Incomplete candles cannot fire.

### Stale-data and clock safety

- `now` and `lastUpdateAt` passed to the engine are derived from the server tick's `epoch * 1000` — not `Date.now()`. A slow or fast device clock cannot block or fake a candle close.
- A 1-second timer marks any asset whose `CandleStore` hasn't updated within `staleDataThresholdMs` as `DATA STALE`. The next tick clears it.
- On disconnect, all rows are marked `DATA STALE`; on reconnect, subscriptions are cleared, history is reloaded, and ticks resubscribe.
- Startup is session-gated: if the user stops mid-load, in-flight work is discarded.

---

## Tests

```bash
npm test
```

**118 tests, 0 fail.** Coverage by module:

- `indicators/` — EMA/RSI/ATR against hand-computed reference cases, edge cases (flat, all-loss, all-gain), warm-up nulls, no NaN/Infinity.
- `strategy/` — rule evaluation (bullish/bearish/overbought/oversold snapshots), warm-up gating, stale-data gating, duplicate blocking, cooldown blocking, clock-boundary behavior.
- `deriv/` — CandleStore sort/dedupe/validation/rollover, SubscriptionManager.
- `utils/` — session tracking, pip-size decimals, guarded start, stale-check with injectable `now`.
- `notifications/` — telegram client (success, HTTP error, network error, timeout, missing endpoint).
- `worker/` — schema validation (required fields, ranges, unknown-field dropping), message formatting (RISE/FALL markers, null handling, plain-text output), rate limiter, dedup store.
- `backtest/` — outcome semantics (win/loss/tie/unknown, duration scaling), replay invariants (flat series emits nothing, rising series emits RISE, no WAIT leaks), report aggregation.

---

## Backtest results

Backtest harness under `assets/js/backtest/` + `scripts/`:

```bash
# Fetch N 1-minute candles from Deriv's public WS (Node 22+)
node scripts/fetch-fixtures.js R_75 1000

# Run one fixture
node scripts/backtest.js tests/fixtures/R_75-1m.json

# Aggregate across every *-1m.json fixture
node scripts/aggregate-backtest.js
```

Outcome semantics: `entry = close of the decision candle`, `exit = close N minutes later` (N = suggested duration scaled to granularity). RISE wins if `exit > entry`, FALL if `exit < entry`. Ties and unknowns are excluded from win rate.

### Results on Deriv synthetic indices (6 symbols, ~5,000 candles)

| Group | n | Win rate | 95% CI |
|-------|---|----------|--------|
| FALL 1m | 1,164 | 49.3% | 46.4%–52.2% |
| FALL 2m | 330 | 51.2% | 45.9%–56.5% |
| RISE 1m | 973 | 48.0% | 44.9%–51.1% |
| RISE 2m | 290 | 52.4% | 46.7%–58.1% |

**All four groups fall in the coin-flip range.** At n=1,164, the 95% confidence interval half-width is ±2.9% — the sample cannot distinguish the observed win rate from 50%. Deriv's Rise/Fall payout is typically below 100%, so the break-even win rate is roughly 54%–58%; the observed rates are far below that.

This is the expected outcome. Deriv volatility indices are generated from a volatility model with no exploitable trend structure, and RSI+EMA on a random walk does not predict the future. The harness is being honest — that is its job.

**Do not trade this strategy with real money.** Running a demo/paper account before any live use is not optional.

---

## File structure

```
volta-signal/
├── index.html                              SPA shell + CDN references
├── README.md
├── LICENSE
├── package.json                            dev deps only (typescript, wrangler)
├── tsconfig.json                           noEmit, checkJs, no @types
│
├── assets/
│   ├── css/styles.css
│   ├── images/logo.svg
│   └── js/
│       ├── app.js                          Alpine wiring + signal pipeline
│       ├── config.js                       non-secret defaults
│       ├── state/
│       │   ├── app-state.js
│       │   └── preferences.js
│       ├── deriv/
│       │   ├── connection.js               WS lifecycle + reconnect
│       │   ├── requests.js                 request builders
│       │   ├── symbols.js                  active_symbols + pip_size
│       │   ├── history.js                  candle history normalization
│       │   ├── subscriptions.js            tick subscribe (processes initial tick)
│       │   ├── candle-store.js             sort/dedupe/rollover
│       │   └── subscription-manager.js     per-symbol unsubscribe tracking
│       ├── chart/
│       │   ├── chart-controller.js         Lightweight Charts lifecycle
│       │   └── chart-series.js             candle + line data
│       ├── indicators/
│       │   ├── ema.js
│       │   ├── rsi.js
│       │   └── atr.js
│       ├── strategy/
│       │   ├── analyzer.js                 indicator snapshot
│       │   ├── filters.js                  volatility/cooldown/stale
│       │   ├── signal-engine.js            evaluateSignal + SignalTracker
│       │   ├── duration.js                 expiry suggestion (experimental)
│       │   └── signal-types.js             JSDoc typedefs
│       ├── notifications/
│       │   └── telegram-client.js          POST to Worker, no credentials
│       ├── storage/
│       │   └── signal-history.js           bounded localStorage
│       ├── backtest/
│       │   ├── replay.js                   candle replay through engine
│       │   ├── outcomes.js                 win/loss/tie/unknown per signal
│       │   └── report.js                   per-group aggregation
│       ├── utils/
│       │   ├── time.js                     candleStartTime + isStale(now)
│       │   ├── format.js                   decimals from pip_size
│       │   ├── session.js                  in-flight invalidation
│       │   ├── lifecycle.js                guardedStart
│       │   ├── ids.js
│       │   ├── validation.js
│       │   └── logger.js                   token redaction
│       └── types/types.d.ts                ambient (Alpine, LightweightCharts)
│
├── worker/
│   ├── src/
│   │   ├── index.js                        fetch handler + CORS
│   │   ├── validate.js                     strict schema
│   │   ├── format.js                       server-side message builder
│   │   └── limits.js                       rate limiter + dedup
│   ├── wrangler.toml                       non-secret config
│   └── README.md
│
├── scripts/
│   ├── backtest.js                         CLI: fixture → report
│   ├── fetch-fixtures.js                   Deriv WS → JSON fixture
│   └── aggregate-backtest.js               multi-symbol aggregation
│
├── tests/
│   ├── deriv/           candle-store, subscription-manager
│   ├── indicators/      ema, rsi, atr
│   ├── strategy/        analyzer, filters, duration, signal-engine
│   ├── utils/           time, session, format, lifecycle
│   ├── notifications/   telegram-client
│   ├── worker/          validate, format, limits
│   ├── backtest/        outcomes, replay, report
│   └── fixtures/        synthetic-1m.json, *-1m.json
│
└── docs/
    ├── media/                              README demo GIFs
    ├── 01-product-design.md
    ├── 02-architecture.md
    ├── 03-file-structure.md
    ├── 04-cdns-and-dependencies.md
    ├── 05-market-data-and-strategy.md
    ├── 06-telegram-security-and-deployment.md
    └── 07-development-roadmap.md
```

---

## Documentation

- [Product and UI design](docs/01-product-design.md)
- [Architecture](docs/02-architecture.md)
- [File structure](docs/03-file-structure.md)
- [CDNs and dependencies](docs/04-cdns-and-dependencies.md)
- [Deriv data and signal strategy](docs/05-market-data-and-strategy.md)
- [Telegram security and deployment](docs/06-telegram-security-and-deployment.md)
- [Development roadmap and testing](docs/07-development-roadmap.md)

---

## Limitations

- Public market data does not authorize account actions.
- A signal is a technical-analysis observation, not a prediction guarantee.
- A 1-minute analysis candle is not a 1-minute contract expiry.
- Suggested expiry durations are marked `durationExperimental: true` — the mapping from indicator strength to duration is untested.
- Backtest results do not support profitability claims; the observed win rate on Deriv synthetic indices is consistent with 50%.
- The Worker's rate limiter and dedup store are in-memory per-isolate — best-effort only. Upgrade to Cloudflare KV or a Durable Object if abuse becomes a concern.
- Browser localStorage is not a reliable audit database. For rigorous performance analysis, persist results separately.
- TradingView Lightweight Charts requires attribution (included in the page footer).
- `tsconfig.json` sets `"types": []` — the project uses browser + ES libs only; adding `@types/*` packages will require updating this.

---

## Disclaimer

This project is software for market monitoring, research, and signal delivery. It is not financial advice. Synthetic indices can move unpredictably, and technical indicators can produce false signals. Test with historical data and demo workflows before relying on any signal.
