#!/usr/bin/env bash
# Copies the database into backups/ and keeps the newest 14 copies. Runs every night (server/setup.sh).
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
mkdir -p backups
file="backups/traderboard-$(date +%Y-%m-%d-%H%M%S).dump"
trap 'rm -f "$file.part"' EXIT
docker compose exec -T db pg_dump -U traderboard -Fc traderboard > "$file.part"
mv "$file.part" "$file"
# Only reached after a good copy, so failing nights never use up the old ones.
ls -1 backups/traderboard-*.dump | head -n -14 | xargs -r rm --
echo "Saved $file ($(du -h "$file" | cut -f1))"
