# 5. Deriv Market Data and Signal Strategy

## Market-data source

Use Deriv’s public market-data WebSocket:

``` text
wss://api.derivws.com/trading/v1/options/ws/public
```

Official API overview:
https://developers.deriv.com/docs/intro/api-overview/

The public endpoint provides public market data without account
authentication. It does not provide account-scoped actions such as
placing trades or reading balances.

Use the current Deriv API documentation and published schemas to
implement each request. Relevant documentation:

- Active symbols: https://developers.deriv.com/docs/data/active-symbols/
- Tick stream: https://developers.deriv.com/docs/data/ticks/
- Tick history and candle history:
  https://developers.deriv.com/docs/data/ticks-history/
- Public WebSocket endpoint:
  https://developers.deriv.com/docs/options/ws-public/

Deriv may evolve its API. Confirm the exact request/response shape
against the current documentation before implementing the client. Do not
assume an older `ws.binaryws.com/websockets/v3` example is
interchangeable with the current endpoint.

## Initial asset focus

Start with a configurable watchlist of synthetic volatility indices.
Candidate symbols often used for these markets include:

| Display label             | Candidate symbol |
|---------------------------|------------------|
| Volatility 10 Index       | `R_10`           |
| Volatility 25 Index       | `R_25`           |
| Volatility 50 Index       | `R_50`           |
| Volatility 75 Index       | `R_75`           |
| Volatility 100 Index      | `R_100`          |
| Volatility 100 (1s) Index | `1HZ100V`        |

These are candidate identifiers, not a guarantee that every instrument
is currently active or available for the intended contract. Request
active symbols at runtime and match the returned symbol identifiers. Do
not hard-fail if one candidate is absent.

## Candle data

Start with 1-minute candles (`granularity: 60`) for the initial
strategy. Deriv’s tick-history candle mode documents supported
granularities including 60, 120, 180, and 300 seconds.

The system should:

- Request enough historical candles to warm up RSI, EMA, and ATR.
- Validate all OHLC values and timestamps.
- Keep candles sorted by time.
- Deduplicate by candle timestamp.
- Distinguish the currently forming candle from completed candles.
- Recalculate the current chart as live updates arrive.
- Generate a confirmed signal only after a candle has closed.
- Stop analysis when data is stale or incomplete.

A 1-minute analysis candle does **not** imply a 1-minute contract
expiry. Analysis timeframe and contract duration are separate settings.

## Indicator definitions

### EMA

For period `N`:

``` text
alpha = 2 / (N + 1)

EMA_today = (Close_today * alpha)
          + (EMA_previous * (1 - alpha))
```

Initial seed convention must be documented and consistent. A common seed
is the simple moving average of the first `N` closes.

Initial test parameters:

- Fast EMA: 9
- Slow EMA: 21

### RSI

Use Wilder’s RSI with an initial period of 14.

``` text
RS = Average Gain / Average Loss
RSI = 100 - (100 / (1 + RS))
```

Define behavior for zero average loss, zero average gain, flat prices,
and insufficient history. Test the implementation against known
reference values.

Initial test parameter:

- RSI period: 14

### ATR

Use Average True Range with a 14-period Wilder smoothing approach.

``` text
True Range = max(
  High - Low,
  abs(High - Previous Close),
  abs(Low - Previous Close)
)
```

ATR helps describe recent movement size. A raw ATR value is not
comparable across differently priced assets, so consider normalizing it
(for example, ATR divided by close) or comparing it with that same
asset’s rolling ATR history.

Initial test parameter:

- ATR period: 14

## Initial strategy hypothesis

These rules are starting hypotheses for backtesting, not proven
profitable settings.

### Candidate RISE setup

- EMA 9 is above EMA 21.
- Latest completed close is above EMA 9.
- RSI is above a configurable momentum threshold, initially 55.
- RSI is not beyond a configurable overbought exclusion threshold.
- ATR/normalized volatility passes the asset-specific activity filter.
- Candle data is fresh and complete.
- No duplicate/cooldown rule blocks the signal.

### Candidate FALL setup

- EMA 9 is below EMA 21.
- Latest completed close is below EMA 9.
- RSI is below a configurable momentum threshold, initially 45.
- RSI is not beyond a configurable oversold exclusion threshold.
- ATR/normalized volatility passes the asset-specific activity filter.
- Candle data is fresh and complete.
- No duplicate/cooldown rule blocks the signal.

### WAIT / NO_SIGNAL

Return no signal when:

- EMA direction and RSI momentum disagree.
- RSI is in a neutral region.
- Volatility is too low or outside tested bounds.
- The market data is stale.
- There are too few candles.
- A candle is incomplete or invalid.
- A cooldown is active.
- The asset has not been confirmed active.

Do not force a signal simply because the UI expects one.

## Suggested expiry duration

The engine may suggest a duration from 1 to 5 minutes, but it must not
claim that indicator strength automatically predicts the best expiry.

Treat duration selection as a separate model/rule that must be evaluated
empirically. Record outcomes separately for each asset and duration.

Possible initial experiment:

| Suggested expiry | Hypothesis to test               |
|------------------|----------------------------------|
| 1 minute         | Very short momentum continuation |
| 2 minutes        | Short momentum continuation      |
| 3 minutes        | Sustained short-term trend       |
| 4 minutes        | Longer continuation              |
| 5 minutes        | Stronger sustained movement      |

Do not map “high confidence” directly to “5 minutes” without evidence. A
score is a rule-strength measure, not a calibrated probability of
winning.

## Signal object

Use a stable, versioned internal signal shape:

``` js
/**
 * @typedef {"RISE" | "FALL" | "WAIT"} SignalDirection
 *
 * @typedef {Object} Signal
 * @property {string} id
 * @property {string} symbol
 * @property {string} displayName
 * @property {SignalDirection} direction
 * @property {number | null} suggestedDurationMinutes
 * @property {number} candleTime
 * @property {number} generatedAt
 * @property {number} close
 * @property {number | null} rsi
 * @property {number | null} emaFast
 * @property {number | null} emaSlow
 * @property {number | null} atr
 * @property {string[]} reasons
 * @property {string} strategyVersion
 */
```

Use Unix seconds for chart candle timestamps if required by the chart
library; document timestamp units at every API boundary.

## Signal deduplication and cooldown

Use a key based on symbol, candle timestamp, direction, and strategy
version. Only one signal should be emitted for the same decision candle.

Add per-symbol cooldowns and a maximum notification rate. Cooldowns
should not conceal a genuine change in state from the UI; they should
only govern repeat notifications and signal emission according to the
documented rules.

## Backtesting and measurement

Before relying on notifications, test historical candles with realistic
decision timing:

- Calculate indicators using only information available at the decision
  candle close.
- Simulate entry after the signal is available, not at an earlier candle
  price.
- Evaluate each expiry separately.
- Track wins, losses, ties/voids, missing outcomes, and costs/payout
  assumptions.
- Split development and evaluation periods chronologically.
- Avoid tuning parameters on the same period used to report final
  performance.
- Record sample size and uncertainty.
- Compare results against simple baselines.
- Re-test when the strategy changes.

Do not describe the strategy as accurate or profitable without
transparent, reproducible results.
