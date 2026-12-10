#!/bin/sh
set -eu

if [ -z "${APP_URL:-}" ]; then
  echo "APP_URL ontbreekt. Zet APP_DOMAIN in .env en start opnieuw met docker compose." >&2
  exit 1
fi

host="${APP_URL#https://}"
host="${host%%/*}"
case "$host" in
  *.* ) ;;
  *)
    echo "APP_URL moet een publiek https-adres zijn (nu: $APP_URL)." >&2
    exit 1
    ;;
esac
case "$host" in
  *:*|*" "*)
    echo "APP_DOMAIN moet alleen de hostnaam zijn, zonder https:// (nu: $APP_URL)." >&2
    exit 1
    ;;
esac

encryption="${ENCRYPTION_KEY:-}"
if [ "${#encryption}" -lt 16 ]; then
  echo "ENCRYPTION_KEY ontbreekt of is korter dan 16 tekens." >&2
  exit 1
fi

APP_URL="${APP_URL%/}"
export APP_URL
export HOST=0.0.0.0
export PORT=3000
export NODE_ENV=production
export POCKETBASE_URL="${POCKETBASE_URL:-http://pocketbase:8090}"

export NUXT_POCKETBASE_URL="$POCKETBASE_URL"
export NUXT_POCKETBASE_ADMIN_EMAIL="${POCKETBASE_ADMIN_EMAIL:-}"
export NUXT_POCKETBASE_ADMIN_PASSWORD="${POCKETBASE_ADMIN_PASSWORD:-}"
export NUXT_ENCRYPTION_KEY="$encryption"
export NUXT_AI_PROVIDER="${AI_PROVIDER:-free}"
export NUXT_FREE_BASE_URL="${FREE_BASE_URL:-https://text.pollinations.ai/v1}"
export NUXT_FREE_MODEL="${FREE_MODEL:-openai-fast}"
export NUXT_FREE_API_KEY="${FREE_API_KEY:-}"
export NUXT_OPENAI_API_KEY="${OPENAI_API_KEY:-}"
export NUXT_ANTHROPIC_API_KEY="${ANTHROPIC_API_KEY:-}"
export NUXT_GEMINI_API_KEY="${GEMINI_API_KEY:-}"
export NUXT_OPENAI_MODEL="${OPENAI_MODEL:-gpt-4.1}"
export NUXT_ANTHROPIC_MODEL="${ANTHROPIC_MODEL:-claude-sonnet-4-5}"
export NUXT_GEMINI_MODEL="${GEMINI_MODEL:-gemini-3.8-flash}"
export NUXT_IMAGE_PROVIDER="${IMAGE_PROVIDER:-openai}"
export NUXT_OPENAI_IMAGE_MODEL="${OPENAI_IMAGE_MODEL:-gpt-image-1}"
export NUXT_MAIL_API_URL="${MAIL_API_URL:-}"
export NUXT_MAIL_API_KEY="${MAIL_API_KEY:-}"
export NUXT_OUTREACH_DAILY_LIMIT="${OUTREACH_DAILY_LIMIT:-50}"
export NUXT_GOOGLE_CLIENT_ID="${GOOGLE_CLIENT_ID:-}"
export NUXT_GOOGLE_CLIENT_SECRET="${GOOGLE_CLIENT_SECRET:-}"
export NUXT_PUBLIC_AI_PROVIDER="${AI_PROVIDER:-free}"
export NUXT_PUBLIC_IMAGE_PROVIDER="${IMAGE_PROVIDER:-openai}"
export NUXT_PUBLIC_APP_URL="$APP_URL"
export NUXT_PUBLIC_POCKETBASE_URL="$APP_URL/pb"

cd /app
exec node .output/server/index.mjs
