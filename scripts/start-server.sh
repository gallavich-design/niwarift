#!/bin/sh
# Production start: apply migrations (never resets data), fill the catalogue on first boot, serve.
set -e
if [ -z "$AUTH_SECRET" ] && [ -z "$APP_PASSWORD" ]; then
  echo "AUTH_SECRET is not set. Set it (a long random string) so log-in sessions can be signed." >&2
  exit 1
fi
npx prisma migrate deploy
# First boot: card catalogue + today's prices in the background, so the site is up immediately.
npx tsx scripts/first-run.ts &
exec npx next start -H 0.0.0.0 -p "${PORT:-3000}"
