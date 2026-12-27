#!/usr/bin/env bash
# Puts a copy from backups/ back:  bash server/restore.sh backups/traderboard-....dump
# The data it replaces stays in the database "traderboard_before" until the next restore.
set -euo pipefail
file=$(realpath "${1:?Which copy? See: ls backups}")
cd "$(dirname "$0")/.."
db() { docker compose exec -T db "$@"; }
# The copy is unpacked beside the live data first, so a broken file changes nothing.
db dropdb -U traderboard --if-exists traderboard_new
db createdb -U traderboard traderboard_new
db pg_restore -U traderboard -d traderboard_new --exit-on-error < "$file"
docker compose stop site
trap 'docker compose start site' EXIT
db dropdb -U traderboard --if-exists --force traderboard_before
db psql -U traderboard -d postgres -v ON_ERROR_STOP=1 -q --single-transaction \
  -c 'ALTER DATABASE traderboard RENAME TO traderboard_before' -c 'ALTER DATABASE traderboard_new RENAME TO traderboard'
echo "Restored $file"
