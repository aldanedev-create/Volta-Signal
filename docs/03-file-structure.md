# 3. File Structure Blueprint

## Proposed repository

``` text
volta-signal/
│
├── index.html
├── README.md
├── LICENSE
├── .gitignore
├── tsconfig.json
│
├── assets/
│   ├── css/
│   │   └── styles.css
│   │
│   ├── images/
│   │   └── logo.svg
│   │
│   └── js/
│       ├── app.js
│       ├── config.js
│       │
│       ├── state/
│       │   ├── app-state.js
│       │   └── preferences.js
│       │
│       ├── deriv/
│       │   ├── connection.js
│       │   ├── requests.js
│       │   ├── symbols.js
│       │   ├── history.js
│       │   ├── subscriptions.js
│       │   └── candle-store.js
│       │
│       ├── chart/
│       │   ├── chart-controller.js
│       │   └── chart-series.js
│       │
│       ├── indicators/
│       │   ├── ema.js
│       │   ├── rsi.js
│       │   └── atr.js
│       │
│       ├── strategy/
│       │   ├── analyzer.js
│       │   ├── signal-engine.js
│       │   ├── filters.js
│       │   ├── duration.js
│       │   └── signal-types.js
│       │
│       ├── notifications/
│       │   └── telegram-client.js
│       │
│       ├── storage/
│       │   ├── signal-history.js
│       │   └── settings-storage.js
│       │
│       └── utils/
│           ├── time.js
│           ├── validation.js
│           ├── logger.js
│           └── ids.js
│
├── worker/
│   ├── src/
│   │   └── index.js
│   ├── wrangler.toml
│   └── README.md
│
├── tests/
│   ├── indicators/
│   │   ├── ema.test.js
│   │   ├── rsi.test.js
│   │   └── atr.test.js
│   ├── strategy/
│   │   └── signal-engine.test.js
│   └── fixtures/
│       └── sample-candles.json
│
└── docs/
    ├── 01-product-design.md
    ├── 02-architecture.md
    ├── 03-file-structure.md
    ├── 04-cdns-and-dependencies.md
    ├── 05-market-data-and-strategy.md
    ├── 06-telegram-security-and-deployment.md
    └── 07-development-roadmap.md
```

## File responsibilities

### Root files

| File            | Responsibility                                                  |
|-----------------|-----------------------------------------------------------------|
| `index.html`    | Single-page application shell; CDN references; app mount points |
| `README.md`     | Project overview and documentation index                        |
| `tsconfig.json` | TypeScript check-only settings for JavaScript/JSDoc             |
| `.gitignore`    | Exclude local secrets, generated files, and editor state        |

### Application entry and configuration

| File                   | Responsibility                                                                 |
|------------------------|--------------------------------------------------------------------------------|
| `app.js`               | Register Alpine data components and start the UI                               |
| `config.js`            | Non-secret defaults: timeframe, indicator periods, API endpoint, feature flags |
| `state/app-state.js`   | UI state and derived display state                                             |
| `state/preferences.js` | Asset selections and user-adjustable strategy preferences                      |

Never put Telegram tokens or private account credentials in `config.js`.

### Deriv modules

| File               | Responsibility                                       |
|--------------------|------------------------------------------------------|
| `connection.js`    | WebSocket lifecycle and reconnection                 |
| `requests.js`      | Build and validate documented Deriv request payloads |
| `symbols.js`       | Request and filter active symbols                    |
| `history.js`       | Historical tick/candle requests and normalization    |
| `subscriptions.js` | Manage live subscriptions and unsubscribe operations |
| `candle-store.js`  | Store, order, deduplicate, and update candle data    |

### Chart modules

| File                  | Responsibility                               |
|-----------------------|----------------------------------------------|
| `chart-controller.js` | Create chart, resize, change symbol, dispose |
| `chart-series.js`     | Update candlestick and EMA series            |

### Indicator modules

Each indicator module should be deterministic and should not depend on
Alpine, the DOM, WebSocket state, or chart objects.

| File     | Responsibility  |
|----------|-----------------|
| `ema.js` | EMA calculation |
| `rsi.js` | RSI calculation |
| `atr.js` | ATR calculation |

### Strategy modules

| File               | Responsibility                                                |
|--------------------|---------------------------------------------------------------|
| `analyzer.js`      | Combine indicator snapshots and market context                |
| `signal-engine.js` | Return RISE, FALL, or WAIT with reasons                       |
| `filters.js`       | Volatility, stale data, candle quality, and cooldown filters  |
| `duration.js`      | Return a tested 1–5 minute expiry suggestion or no suggestion |
| `signal-types.js`  | JSDoc typedefs for signals and strategy configuration         |

### Notification and storage modules

| File                  | Responsibility                                     |
|-----------------------|----------------------------------------------------|
| `telegram-client.js`  | POST signal event to the Worker; no Telegram token |
| `signal-history.js`   | Store bounded local signal history                 |
| `settings-storage.js` | Save non-secret user preferences                   |

### Worker

| File                   | Responsibility                                                                          |
|------------------------|-----------------------------------------------------------------------------------------|
| `worker/src/index.js`  | Validate requests, enforce origin/rate controls, format Telegram message, call Telegram |
| `worker/wrangler.toml` | Worker name and non-secret deployment configuration                                     |
| `worker/README.md`     | Secret setup and deployment instructions                                                |

### Tests

Test indicator math against known input/output fixtures. Test strategy
rules using deterministic candle data. Test failure cases such as
insufficient candles, flat prices, missing values, stale data, and
repeated candle timestamps.

## Module rules

- Use native JavaScript ES modules with explicit relative imports,
  including `.js` extensions.
- Keep indicators and strategy calculations independent of the UI.
- Keep Deriv protocol parsing separate from normalized internal candle
  types.
- Keep notification delivery separate from signal generation.
- Use JSDoc typedefs for shared data shapes.
- Avoid one giant `app.js`; it should compose modules, not contain every
  implementation.
