#!/usr/bin/env bash
# Sets TraderBoard up on a new Ubuntu server, and updates it later: safe to run again, it keeps .env and the data.
#   bash server/setup.sh
set -euo pipefail
cd "$(dirname "$0")/.."
[ "$(id -u)" = 0 ] || { echo "Please run it as root: sudo bash server/setup.sh"; exit 1; }

# ask NAME "question" "what a right answer looks like" [secret]
ask() {
  local answer
  while :; do
    if [ "${4:-}" = secret ]; then read -rsp "$2: " answer; echo " (${#answer} characters received)"; else read -rp "$2: " answer; fi
    if [[ "$answer" =~ $3 ]]; then printf -v "$1" '%s' "$answer"; return; fi
    echo "  That does not look right. Please try again."
  done
}

if [ ! -f .env ]; then
  echo "Five questions. The answers stay on this server, in the file .env."
  ask DOMAIN "Web address, without https:// (example: traderboard.com)" '^[a-z0-9.-]+\.[a-z]{2,}$'
  ask CLERK_PUBLISHABLE_KEY "Clerk Publishable key" '^pk_(test|live)_[A-Za-z0-9+/=_-]+$'
  # Letters and digits only after the start, so a key pasted twice in a row is refused.
  ask CLERK_SECRET_KEY "Clerk Secret key (nothing shows while you paste it: paste once, then press Enter)" '^sk_(test|live)_[A-Za-z0-9]+$' secret
  ask ADMIN_EMAILS "Your sign-in e-mail (opens the Admin page)" "^[^@[:space:]']+@[^@[:space:]']+$"
  ask CONTACT_EMAIL "E-mail address customers can write to" "^[^@[:space:]']+@[^@[:space:]']+$"
fi

export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
apt-get update -q
apt-get install -y -q curl openssl cron ufw unattended-upgrades
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' > /etc/apt/apt.conf.d/20auto-upgrades
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443
ufw --force enable

if [ ! -f .env ]; then
  address=$(curl -4 -fsS https://1.1.1.1/cdn-cgi/trace | sed -n 's/^ip=//p')
  (umask 077; cat > .env.new <<END
DOMAIN='$DOMAIN'
# Other names that lead to it, separated by commas (example: www.traderboard.com). They need an A record too.
REDIRECT_FROM=''
CLERK_PUBLISHABLE_KEY='$CLERK_PUBLISHABLE_KEY'
CLERK_SECRET_KEY='$CLERK_SECRET_KEY'
ADMIN_EMAILS='$ADMIN_EMAILS'
CONTACT_EMAIL='$CONTACT_EMAIL'
# This server's own address: customers enter it when they make a Binance key.
SERVER_IPS='$address'
# Never change these two. The first opens the database, the second the exchange keys customers connected.
DB_PASSWORD='$(openssl rand -hex 24)'
EXCHANGE_KEYS_SECRET='$(openssl rand -hex 32)'
# CoinGecko's free service. Take this line away before you charge customers (LAUNCH.md).
COINGECKO_FREE='on'
END
  )
  mv .env.new .env
fi

docker compose up -d --build
docker compose exec -T gateway caddy reload --config /etc/caddy/Caddyfile || docker compose restart gateway
docker image prune -f >/dev/null
echo "30 3 * * * root bash '$PWD/server/backup.sh' >> /var/log/traderboard-backup.log 2>&1" > /etc/cron.d/traderboard-backup

echo "Waiting for the site to answer..."
for _ in $(seq 60); do
  if docker compose exec -T site python -c "import urllib.request as u; u.urlopen('http://127.0.0.1:3000/api/healthz', timeout=5)" 2>/dev/null; then
    echo "TraderBoard is running: https://$(sed -n "s/^DOMAIN='\(.*\)'$/\1/p" .env)"
    exit 0
  fi
  sleep 3
done
echo "The site does not answer yet. Its last messages:"
docker compose logs --tail 40 site
exit 1
