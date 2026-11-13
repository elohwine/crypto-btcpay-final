#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

API_APP="crypto-btcpay-final-api"
FRONTEND_APP="crypto-btcpay-final-frontend"
DB_APP="crypto-btcpay-final-db"
REGION="iad"

if [[ -z "${FLY_API_TOKEN:-}" ]]; then
  if command -v fly >/dev/null 2>&1; then
    export FLY_API_TOKEN="$(fly auth token 2>/dev/null || true)"
  fi
fi

if [[ -z "${FLY_API_TOKEN:-}" ]]; then
  echo "Error: FLY_API_TOKEN is not set."
  echo "Set it in your shell or configure flyctl auth, then re-run this script."
  exit 1
fi

fly() {
  docker run --rm \
    -e FLY_API_TOKEN="$FLY_API_TOKEN" \
    -v "$ROOT_DIR":/workspace \
    -w /workspace \
    flyio/flyctl:latest "$@"
}

echo "==> Ensuring Fly apps exist"
fly apps create "$API_APP" || true
fly apps create "$FRONTEND_APP" || true

echo "==> Ensuring Fly Postgres exists"
if ! fly status -a "$DB_APP" >/dev/null 2>&1; then
  fly postgres create \
    --name "$DB_APP" \
    --region "$REGION" \
    --initial-cluster-size 1 \
    --vm-size shared-cpu-1x \
    --volume-size 10 \
    --password postgres
fi

echo "==> Ensuring API has DATABASE_URL"
# grep -q closes the pipe early; with pipefail that looks like a missing secret.
secrets_list="$(fly secrets list -a "$API_APP" || true)"
if ! grep -q "DATABASE_URL" <<<"$secrets_list"; then
  fly postgres attach --app "$API_APP" "$DB_APP"
fi

echo "==> Deploying API"
fly deploy --config apps/api/fly.toml --remote-only

echo "==> Deploying frontend"
fly deploy --config apps/frontend/fly.toml --remote-only --build-arg REACT_APP_API_URL="https://$API_APP.fly.dev"

echo "==> Done"
echo "Frontend: https://$FRONTEND_APP.fly.dev"
echo "API: https://$API_APP.fly.dev"
