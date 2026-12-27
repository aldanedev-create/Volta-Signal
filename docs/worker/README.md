# Volta Signal Notification Worker

This directory contains the separate Cloudflare Worker used to send
validated signal notifications to Telegram.

## Secrets

Configure these with Cloudflare Worker secrets:

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHAT_ID`

Configure `ALLOWED_ORIGIN` as a non-secret environment variable.

For local development, use a local `.dev.vars` file and ensure it is
ignored by Git.

## Security requirements

- Never return secret values.
- Never log Telegram API URLs containing the bot token.
- Never accept a destination chat ID from the browser.
- Validate all incoming signal fields.
- Enforce rate limits and duplicate protection.
- Treat CORS/Origin checks as defence in depth, not authentication.

See `../docs/06-telegram-security-and-deployment.md` before implementing
or deploying the Worker.
