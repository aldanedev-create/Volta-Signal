# 2. System Architecture

## High-level architecture

``` text
┌─────────────────────────────────────────────────────────────┐
│                    GitHub Pages (SPA)                        │
│                                                             │
│  HTML + Bootstrap + Alpine.js + native JavaScript modules  │
│                                                             │
│  UI state  ── Deriv client ── Candle store                  │
│      │             │              │                         │
│      │             └── WebSocket ─┘                         │
│      │                            │                         │
│      └──────── Signal engine ◄────┘                         │
│                    │                                        │
│          RSI / EMA / ATR / filters                          │
│                    │                                        │
│          Signal history + chart                             │
│                    │                                        │
│          Notification client                                │
└────────────────────┬────────────────────────────────────────┘
                     │ HTTPS POST (signal event only)
                     ▼
┌─────────────────────────────────────────────────────────────┐
│               Cloudflare Worker                             │
│  Origin validation / schema validation / rate limiting      │
│  Fixed Telegram chat target / secret token                  │
└────────────────────┬────────────────────────────────────────┘
                     │ HTTPS Telegram Bot API
                     ▼
                Private Telegram chat
```

## Frontend responsibilities

The browser application is responsible for:

- Opening the Deriv public market-data WebSocket.
- Requesting active symbols and historical candles.
- Maintaining a bounded candle/tick cache.
- Updating the selected chart.
- Calculating indicators.
- Evaluating strategy rules on completed candles.
- Preventing duplicate signals.
- Displaying signal history.
- Sending signal notifications to the Worker.

The browser must not contain the Telegram bot token.

## Deriv connection

Use Deriv’s current documented public WebSocket endpoint:

``` text
wss://api.derivws.com/trading/v1/options/ws/public
```

The endpoint is intended for public market data and does not require
account authentication. It does not provide account-scoped actions such
as placing trades or reading balances.

Use the current Deriv API documentation and schemas for exact request
and response payloads. Do not copy request shapes from older Deriv API
examples without checking that they apply to the current endpoint.

Suggested client responsibilities:

- `connect()` — open the WebSocket and register handlers.
- `disconnect()` — close cleanly and clear connection state.
- `send(request)` — send a validated request only while open.
- `requestActiveSymbols()` — request the current active symbol list.
- `requestCandles(symbol, granularity, count)` — load warm-up candles.
- `subscribeTicks(symbol)` — subscribe to live ticks if required.
- `subscribeCandles(symbol, granularity)` — use the supported current
  candle stream pattern if available.
- `handleMessage(message)` — parse and route responses.
- `handleError(error)` — expose safe diagnostic information.
- `scheduleReconnect()` — reconnect with bounded exponential backoff and
  jitter.

Use request IDs or another documented correlation mechanism to associate
responses with requests. Do not assume responses always arrive in the
same order as requests.

## Data flow and candle lifecycle

1.  Fetch historical candles for each enabled symbol.
2.  Validate timestamps, ordering, OHLC values, and duplicate
    timestamps.
3.  Sort candles chronologically.
4.  Calculate indicator warm-up values.
5.  Subscribe to the live data stream.
6.  Update the current forming candle as ticks arrive, if the API flow
    requires local candle construction.
7.  Mark a candle complete only when its interval has ended and the next
    interval or authoritative candle update confirms the close.
8.  Evaluate the signal once per completed candle.
9.  Record the decision and apply duplicate/cooldown rules.

Do not treat a partially formed candle as a confirmed candle-close
signal.

## Signal engine boundary

The strategy engine should be pure where possible:

``` text
validated candles + strategy config
                 │
                 ▼
          indicator calculations
                 │
                 ▼
          market condition filters
                 │
                 ▼
           signal evaluation
                 │
                 ▼
  RISE | FALL | WAIT + reasons + metadata
```

A strategy module must not open WebSockets, update the DOM, or call
Telegram. This separation makes the calculations easier to unit-test and
backtest.

## Notification boundary

The frontend sends only a signal event to the Worker. The Worker owns
the Telegram token and fixed recipient configuration.

The Worker must not trust frontend-provided chat IDs, arbitrary Telegram
API methods, or arbitrary message text. Validate the payload and
construct the Telegram message server-side from approved fields.

## Failure handling

- WebSocket closed: mark market data disconnected and stop signal
  generation.
- Reconnect in progress: mark data stale; do not issue signals.
- Missing candle history: wait for warm-up.
- Invalid/out-of-order candle: reject it and record a diagnostic.
- Duplicate candle: ignore it.
- Worker unavailable: retain a local delivery-failed record and apply
  bounded retry rules.
- Telegram API error: report notification failure without changing the
  underlying market signal.
