# 4. CDNs and Dependencies

The frontend is intentionally build-free. Dependencies are loaded from
CDNs in `index.html`; application code is plain JavaScript ES modules.

Pin exact dependency versions for a production deployment and keep the
version and Subresource Integrity (SRI) values together. Do not use
unpinned `latest` URLs in a production release.

## Frontend CDN list

### 1. Bootstrap 5.3.9 CSS

Use Bootstrap for the responsive grid, layout, cards, forms, buttons,
tables, badges, modals, and utility classes.

``` html
<link
  href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/css/bootstrap.min.css"
  rel="stylesheet"
  integrity="sha384-yEPZ7jP9S0QKiUQ0m3jjsO4ProIW7wvR9gXkI7JOGa2XVsw53Yke2bsdkBbjmmiX"
  crossorigin="anonymous"
>
```

Official documentation:
https://getbootstrap.com/docs/5.3/getting-started/introduction/

### 2. Bootstrap 5.3.9 JavaScript bundle

The bundle includes Popper. Use it for Bootstrap’s interactive
components such as dropdowns, tooltips, popovers, and modals.

``` html
<script
  src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/js/bootstrap.bundle.min.js"
  integrity="sha384-WyOxWvTyr1QaMPfiPJSv76iReVthorl5uWlFtZPyK0IEB0hGzo9y5Bp9mYanr8Bu"
  crossorigin="anonymous"
></script>
```

If the app only uses Bootstrap CSS utilities and no Bootstrap JavaScript
components, the bundle can be omitted.

### 3. Alpine.js

Use Alpine.js for UI state and interactions. The app does not need Vue,
React, or a frontend build system.

For a native ES-module setup, import Alpine from its CDN module
distribution in `assets/js/app.js`, register Alpine data components, and
call `Alpine.start()`:

``` js
import Alpine from "https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/module.esm.js";

// Register components before starting Alpine.
Alpine.data("voltaApp", () => ({
  // UI state and methods
}));

window.Alpine = Alpine;
Alpine.start();
```

Replace `3.x.x` with a specific tested Alpine 3 release before
production. The example is a version pattern, not a recommendation to
deploy a floating version.

Official documentation: https://alpinejs.dev/essentials/installation

### 4. TradingView Lightweight Charts

Use Lightweight Charts for the candlestick chart and EMA overlays. The
library is visualisation only; it must not calculate or decide signals.

``` html
<script
  src="https://unpkg.com/lightweight-charts@5/dist/lightweight-charts.standalone.production.js"
></script>
```

Pin and test a specific 5.x patch release before production rather than
relying on a floating major version. The standalone build exposes the
`LightweightCharts` global.

Official documentation:
https://tradingview.github.io/lightweight-charts/docs/5.0

**Attribution requirement:** Lightweight Charts requires a TradingView
attribution notice and a link to TradingView on a public page of the
application. Include the required notice from the library’s `NOTICE`
file and link to https://www.tradingview.com.

## Dependencies that do not need a CDN

| Technology         | Why no CDN is needed                          |
|--------------------|-----------------------------------------------|
| Deriv WebSocket    | Browser-native `WebSocket` API                |
| RSI                | Implement as a small local JavaScript module  |
| EMA                | Implement as a small local JavaScript module  |
| ATR                | Implement as a small local JavaScript module  |
| Telegram           | Worker calls Telegram Bot API over HTTPS      |
| JSDoc              | Comments in source JavaScript                 |
| TypeScript checker | Development/CI tool; not shipped to browser   |
| Cloudflare Worker  | Deployed separately; not a browser dependency |

## Type checking without a build step

Use JSDoc annotations and TypeScript’s JavaScript checking. This does
not convert the project to TypeScript and does not bundle or emit
JavaScript.

Example file header:

``` js
// @ts-check

/**
 * @typedef {Object} Candle
 * @property {number} time Unix timestamp in seconds.
 * @property {number} open
 * @property {number} high
 * @property {number} low
 * @property {number} close
 */

/**
 * @param {Candle[]} candles
 * @returns {number | null}
 */
export function latestClose(candles) {
  if (candles.length === 0) return null;
  return candles[candles.length - 1].close;
}
```

Suggested `tsconfig.json`:

``` json
{
  "compilerOptions": {
    "allowJs": true,
    "checkJs": true,
    "noEmit": true,
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "skipLibCheck": true
  },
  "include": [
    "assets/js/**/*.js",
    "worker/src/**/*.js"
  ],
  "exclude": [
    "node_modules"
  ]
}
```

Run the checker in development or CI:

``` bash
npx --yes --package typescript tsc --noEmit
```

This command downloads/runs the checker when needed. It is not part of
the deployed SPA runtime. If CDN-loaded libraries need richer editor
types, add local `.d.ts` declarations for only the APIs the project
uses; do not add a frontend build pipeline solely for type checking.

## Suggested `index.html` dependency order

The application entry point imports Alpine as an ES module. Load the
standalone chart script before the app module so the `LightweightCharts`
global exists when the chart module is initialized.

``` html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#111827">
  <title>Volta Signal</title>

  <link
    href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/css/bootstrap.min.css"
    rel="stylesheet"
    integrity="sha384-yEPZ7jP9S0QKiUQ0m3jjsO4ProIW7wvR9gXkI7JOGa2XVsw53Yke2bsdkBbjmmiX"
    crossorigin="anonymous"
  >
  <link rel="stylesheet" href="./assets/css/styles.css">

  <script src="https://unpkg.com/lightweight-charts@5/dist/lightweight-charts.standalone.production.js"></script>
</head>
<body>
  <main id="app" class="container-fluid py-3">
    <!-- Alpine-powered SPA interface -->
  </main>

  <script
    src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/js/bootstrap.bundle.min.js"
    integrity="sha384-WyOxWvTyr1QaMPfiPJSv76iReVthorl5uWlFtZPyK0IE0hGzo9y5Bp9mYanr8Bu"
    crossorigin="anonymous"
  ></script>
  <script type="module" src="./assets/js/app.js"></script>
</body>
</html>
```

If Bootstrap’s interactive JavaScript components are not used, remove
the Bootstrap bundle script. Keep the app’s custom stylesheet after
Bootstrap so project-specific rules can override framework defaults.

## CDN and supply-chain practices

- Pin versions before a production release.
- Use SRI where the CDN and asset support it; verify the hash for the
  exact file and version.
- Do not mix a version’s URL with another version’s integrity hash.
- Avoid adding libraries for functionality that is small and easy to
  test locally.
- Review dependency licenses and required attribution.
- Consider self-hosting pinned static assets later if CDN availability
  or strict Content Security Policy requirements demand it.
