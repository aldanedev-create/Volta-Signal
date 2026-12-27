# 6. Telegram Security and Deployment

## Security model

The GitHub Pages frontend is public. Every value shipped in its HTML,
JavaScript, CSS, or browser network requests must be treated as public.

Never put any of the following in the frontend repository:

- Telegram bot token.
- Telegram private chat ID if you want it kept confidential.
- Deriv account token or personal access token.
- Deriv OTP.
- Any private account credential.

The browser may know the Cloudflare Worker URL. That URL is not a
secret.

## Notification flow

``` text
Browser SPA
   │
   │ HTTPS POST /signal
   │ JSON signal event (no Telegram token)
   ▼
Cloudflare Worker
   │
   ├── Check HTTP method and content type
   ├── Check allowed Origin (defence in depth)
   ├── Apply rate limits
   ├── Validate payload and field lengths
   ├── Enforce configured recipient
   ├── Format message on the server
   └── Read Telegram token from Worker secret
          │
          │ HTTPS POST
          ▼
     Telegram Bot API sendMessage
```

## Worker secrets

Configure these as Cloudflare Worker secrets:

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHAT_ID`

Use Cloudflare’s secret configuration, not plaintext `vars`, for
credentials.

Official documentation:
https://developers.cloudflare.com/workers/configuration/secrets/

For local Worker development, use `.dev.vars` or the supported local
secret mechanism. Add secret files to `.gitignore`; never commit them.

Example local-only `.dev.vars` shape (use your own values locally; never
put real values in documentation or Git):

``` dotenv
TELEGRAM_BOT_TOKEN=replace_with_local_test_token
TELEGRAM_CHAT_ID=replace_with_private_chat_id
ALLOWED_ORIGIN=https://YOUR-USERNAME.github.io
```

`ALLOWED_ORIGIN` is configuration, not a credential. Configure it as a
non-secret Worker variable for each deployment environment.

## Worker endpoint requirements

The Worker should:

1.  Accept only `POST` requests to the intended route.
2.  Require `application/json`.
3.  Validate `Origin` against the exact GitHub Pages origin configured
    for the deployment.
4.  Validate the JSON body against a strict schema.
5.  Limit request body size.
6.  Restrict allowed symbols and direction values.
7.  Restrict suggested duration to integer values from 1 through 5.
8.  Validate numeric indicator values and reject NaN/infinite values.
9.  Ignore any `chat_id`, Telegram method, or arbitrary destination
    supplied by the browser.
10. Build the Telegram message itself from validated fields.
11. Apply rate limiting and duplicate protection.
12. Return generic errors without exposing secrets or upstream response
    details.

CORS and Origin checks are not authentication. A public endpoint can
still be called by scripts or non-browser clients. Add robust rate
limiting and consider a stronger design if the endpoint becomes abused.
Do not claim that an origin allowlist alone secures the Worker.

For a personal/private tool, consider an additional notification
authorization mechanism. If a static SPA must contain a shared
authorization value, it is public and cannot be treated as a secret. A
stronger private-access approach requires an authenticated gateway or
another server-side access control mechanism.

## Telegram setup

1.  Create a bot through Telegram’s official bot-management flow.
2.  Keep the token private.
3.  Start a conversation with the bot from the intended Telegram account
    or add it to the intended private group.
4.  Obtain the chat ID using a secure setup process.
5.  Set the Worker secrets in Cloudflare.
6.  Send a test notification from the Worker.
7.  Confirm that the Worker never returns or logs the bot token.

Telegram Bot API documentation: https://core.telegram.org/bots/api

The Worker should call the `sendMessage` method over HTTPS. The bot
token is part of the Telegram API request path, so never log the full
URL or expose it in error output.

## GitHub Pages deployment

The frontend repository can be public because it contains no private
credentials.

1.  Push the SPA source to GitHub.
2.  Confirm no `.env`, `.dev.vars`, token, chat ID, or account
    credential is tracked.
3.  Enable GitHub Pages for the intended branch/folder or deployment
    workflow.
4.  Set the correct Worker endpoint URL in the non-secret frontend
    configuration.
5.  Configure the exact deployed frontend origin in the Worker.
6.  Test the app using the deployed HTTPS origin.

GitHub Pages hosts the static frontend. It does not run the Telegram
backend.

## Cloudflare Worker deployment

The Worker is a separate deployment.

- Create the Worker.
- Configure its route/path.
- Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` as secrets.
- Set the allowed frontend origin as a non-secret environment variable.
- Deploy.
- Test invalid methods, invalid origins, invalid payloads, rate limits,
  Telegram errors, and successful delivery.

Do not put secret values in `wrangler.toml`. Keep only non-secret
configuration there.

## Operational controls

- Add a maximum number of notifications per minute/hour.
- Deduplicate by signal ID.
- Avoid retry storms if Telegram is unavailable.
- Keep logs free of credentials and private message contents where
  possible.
- Rotate the bot token if it is exposed.
- Disable notifications quickly through a Worker setting or app control.
- Monitor Worker error rates and Telegram API responses.
