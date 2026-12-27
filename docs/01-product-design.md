# 1. Product and UI Design

## Product definition

Volta Signal is a one-page market-monitoring application for Deriv
Rise/Fall analysis. It scans the volatility indices selected by the
user, calculates technical indicators, evaluates predefined rules, and
displays or forwards qualified signals.

The app should be treated as a **signal assistant**. Version 1 must not
execute trades.

## Primary user workflow

1.  Open the GitHub Pages application.
2.  The app connects to Deriv’s public market-data WebSocket.
3.  The app requests the currently active market symbols.
4.  The user enables the volatility indices they want to monitor.
5.  The app loads enough historical candles to warm up its indicators.
6.  The app subscribes to live market updates.
7.  On each completed candle, the signal engine evaluates the asset.
8.  A qualified signal appears in the dashboard.
9.  If Telegram notifications are enabled, the frontend sends a
    validated signal event to the Cloudflare Worker.
10. The Worker sends a message to the configured private Telegram chat.

## Main screen layout

Keep the entire application on one page. Use Bootstrap’s grid, cards,
tables, badges, forms, navs, and responsive utilities.

### Header

- Product name and compact logo.
- Deriv connection status: Connecting, Connected, Reconnecting,
  Disconnected.
- Telegram notification status: Configured, Disabled, Error.
- Start/Stop monitoring control.

### Overview cards

- Number of enabled assets.
- Number of valid signals for the current session.
- Number of assets currently passing the volatility filter.
- Last successful market-data update.

Do not label these values as profit, win rate, or accuracy unless they
are calculated from a properly defined and sufficiently large test
sample.

### Asset monitor

Each asset row/card should show:

- Display name and Deriv symbol.
- Latest price and timestamp.
- Current trend state.
- RSI(14).
- EMA(9) and EMA(21) relationship.
- ATR(14) or normalized volatility state.
- Signal state: RISE, FALL, WAIT, or DATA STALE.
- Last signal timestamp.

The active symbol list must come from Deriv’s API. A locally configured
list may be used as a preferred filter, but it must not be treated as
proof that a symbol is currently available.

### Selected asset chart

Use a candlestick chart with:

- 1-minute candles as the initial analysis timeframe.
- EMA 9 overlay.
- EMA 21 overlay.
- Crosshair and time scale.
- Clear loading and stale-data states.

The chart is a visual aid. The signal engine must calculate from its own
validated candle data, not scrape values from the chart.

### Signal detail panel

When a signal is generated, show:

- Asset name and symbol.
- Direction: RISE or FALL.
- Suggested expiry: 1, 2, 3, 4, or 5 minutes.
- Candle close time used for the decision.
- RSI, EMA values, ATR/volatility state.
- Rule confirmations and rejected conditions.
- Signal identifier and strategy version.
- Clear label that it is a technical signal, not a guaranteed outcome.

### Signal history

Store a bounded local history for convenience. Each record should
include the symbol, direction, decision timestamp, candle timestamp,
suggested duration, indicator snapshot, strategy version, and delivery
status.

Browser local storage is not a reliable audit database. Export or
persist test results separately if rigorous performance analysis is
required.

### Settings

- Enable/disable each supported asset.
- Candle timeframe (start with 1 minute; only expose tested intervals).
- RSI and EMA periods.
- ATR period and volatility thresholds.
- Minimum signal score / confirmation requirements.
- Per-asset cooldown.
- Telegram notification enable/disable.
- Backend notification endpoint URL.
- Maximum signals per hour/session.

Do not put Telegram credentials or private chat credentials in these
settings.

## Visual direction

Use a restrained trading-terminal style:

- Dark charcoal application background with readable contrast.
- Bootstrap cards with subtle borders.
- Green for RISE, red for FALL, neutral grey for WAIT.
- Amber for warnings and stale data.
- Monospaced numerals for prices and indicator readings.
- Responsive layout: desktop multi-column dashboard; mobile stacked
  cards.
- Avoid flashing animations and visual effects that imply urgency or
  certainty.

Use Bootstrap CSS classes first. Put only product-specific overrides in
`assets/css/styles.css`.

## UI states that must be designed

- Initial loading.
- WebSocket connecting.
- Connected and receiving data.
- Reconnecting after network loss.
- No active symbols returned.
- Insufficient candle history for indicator warm-up.
- Stale data.
- No signal.
- Signal generated.
- Telegram delivery successful.
- Telegram delivery failed.
- Monitoring paused.
- Invalid configuration.

Never display a green “connected” state merely because a WebSocket
object was created. Wait for a successful connection and valid
response/update.
