#!/usr/bin/env bash
# Deletes classroom test data: all accounts except the nicknames in BLOCKLAB_ADMIN_NICKNAMES, with their
# progress, diagnostic and test runs, sessions and activity log. Keeps the question bank and admin accounts.
# Usage: scripts/clean-slate.sh --confirm
set -euo pipefail
if [ "${1:-}" != "--confirm" ]; then
  echo "Refusing to run: this deletes every non-admin account and its data." >&2
  echo "Run again with: scripts/clean-slate.sh --confirm" >&2
  exit 2
fi
cd "$(dirname "$0")/.."
docker compose run --rm --no-deps -e SPRING_PROFILES_ACTIVE=clean-slate app --confirm
