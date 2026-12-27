# 7. Development Roadmap and Acceptance Tests

Build the project in small stages. Each stage should have a working
result before the next one begins.

## Stage 1 — Static SPA foundation

Deliverables:

- `index.html`.
- Bootstrap CSS and optional Bootstrap JS bundle.
- Alpine.js loaded through CDN.
- Native JavaScript ES module entry point.
- Responsive dashboard shell.
- Custom CSS file.
- JSDoc conventions and `tsconfig.json`.

Acceptance:

- The page loads from a local HTTP server.
- The layout works on desktop and mobile.
- Alpine components initialise correctly.
- `tsc --noEmit` reports no project type errors.
- No build or bundling step is required.

## Stage 2 — Deriv market-data client

Deliverables:

- WebSocket connection lifecycle.
- Active-symbol retrieval.
- Historical candle retrieval.
- Live update subscription.
- Normalized candle store.
- Reconnection and stale-data state.

Acceptance:

- Connection state reflects the actual socket lifecycle.
- Active symbols are loaded dynamically.
- Candidate symbols missing from the API are handled safely.
- Candles are ordered and deduplicated.
- Invalid payloads are rejected.
- Disconnected or stale data cannot produce signals.

## Stage 3 — Indicator library

Deliverables:

- EMA implementation.
- Wilder RSI implementation.
- Wilder ATR implementation.
- JSDoc types.
- Deterministic test fixtures.

Acceptance:

- Known reference cases pass.
- Insufficient history returns an explicit unavailable result.
- Flat and zero-gain/zero-loss cases are handled intentionally.
- Indicator calculations do not depend on browser UI state.
- No NaN or Infinity values leak into signal output.

## Stage 4 — Signal engine

Deliverables:

- RISE/FALL/WAIT evaluation.
- Volatility filter.
- Completed-candle confirmation.
- Per-asset cooldown.
- Duplicate signal prevention.
- Suggested-duration experiment module.
- Signal explanation/reasons.

Acceptance:

- Conflicting conditions return WAIT.
- Incomplete candles cannot trigger a confirmed signal.
- Same candle cannot emit repeated signals.
- Each signal records its strategy version and indicator snapshot.
- Duration suggestions are explicitly marked experimental until
  validated.

## Stage 5 — Chart and dashboard integration

Deliverables:

- Candlestick chart.
- EMA overlays.
- Asset selector.
- Live indicator panel.
- Signal history.
- Connection and stale-data indicators.

Acceptance:

- Chart and strategy use the same normalized candle source.
- Chart updates do not cause duplicate strategy evaluations.
- Switching assets cleans up old chart subscriptions.
- Chart resize and teardown work without leaks.
- TradingView attribution is displayed as required by the Lightweight
  Charts license.

## Stage 6 — Telegram notification gateway

Deliverables:

- Cloudflare Worker endpoint.
- Strict request validation.
- Telegram secret configuration.
- Fixed recipient.
- Rate limiting and duplicate protection.
- Notification result state in the SPA.

Acceptance:

- No Telegram token exists in frontend files or browser requests.
- Worker rejects malformed payloads and disallowed origins.
- Browser cannot choose an arbitrary Telegram recipient.
- Successful notifications arrive in the intended chat.
- Telegram failures do not corrupt signal history.
- Logs do not expose credentials.

## Stage 7 — Backtesting and paper monitoring

Deliverables:

- Historical replay tool or test harness.
- Signal outcome recorder.
- Per-asset/per-duration reports.
- Strategy version tracking.
- Demo/paper monitoring period.

Acceptance:

- No look-ahead bias.
- Entry assumptions are explicit.
- Results are separated by asset and expiry.
- Sample size and uncertainty are reported.
- A strategy change creates a new version.
- No profitability claim is made without reproducible evidence.

## Stage 8 — Public deployment

Deliverables:

- GitHub Pages frontend.
- Cloudflare Worker backend.
- Production CDN versions pinned.
- Secret and deployment documentation.
- Error and monitoring guidance.

Acceptance:

- The frontend works over HTTPS.
- Worker secrets are configured outside Git.
- Public repository scan finds no credentials.
- Reconnection and notification failure paths are tested.
- Mobile layout is usable.
- The app clearly states that signals are not guarantees and that
  auto-trading is disabled.

## Definition of done for Version 1

Version 1 is complete when the app can reliably monitor user-selected
active volatility symbols, maintain validated 1-minute candles,
calculate RSI/EMA/ATR, produce explainable Rise/Fall/Wait results only
on completed candles, display the results on one responsive page, and
securely send selected signals to a private Telegram chat through the
Worker.

It is not complete merely because the dashboard displays indicator
numbers or because Telegram accepts a test message.
