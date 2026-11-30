#!/usr/bin/env bash
set -euo pipefail

ENV_FILE="${1:-.env.vercel}"
TARGET_ENV="${2:-production}"

if ! command -v vercel >/dev/null 2>&1; then
  echo "Vercel CLI is required. Install it with: npm i -g vercel" >&2
  exit 1
fi
if [[ ! -f "$ENV_FILE" ]]; then
  echo "Env file not found: $ENV_FILE (copy .env.vercel.example to .env.vercel first)" >&2
  exit 1
fi

while IFS= read -r line || [[ -n "$line" ]]; do
  [[ -z "$line" || "$line" == \#* ]] && continue
  [[ "$line" == *=* ]] || { echo "Invalid env line: $line" >&2; exit 1; }
  key="${line%%=*}"
  value="${line#*=}"
  case "$key" in
    GOOGLE_CLIENT_ID|SUPABASE_URL|SUPABASE_SECRET_KEY) ;;
    *) echo "Refusing unsupported variable: $key" >&2; exit 1 ;;
  esac
  [[ -n "$value" && "$value" != *replace_me* && "$value" != *example.com* && "$value" != *your-google-client-id* ]] || {
    echo "Fill in a real value for $key in $ENV_FILE first." >&2
    exit 1
  }
  printf 'Adding %s to Vercel (%s)\n' "$key" "$TARGET_ENV"
  vercel env add "$key" "$TARGET_ENV" --value "$value" --yes
done < "$ENV_FILE"

echo "Environment variables added. No deployment was started."
