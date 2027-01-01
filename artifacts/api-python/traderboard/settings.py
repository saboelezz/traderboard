"""Settings, read from the environment (LAUNCH.md)."""
import os

PORT = int(os.environ.get("PORT", "3000"))
# Which visitors may connect: everyone, or "127.0.0.1" for this computer only.
HOST = os.environ.get("HOST", "0.0.0.0")
DATABASE_URL = os.environ.get("DATABASE_URL", "")
# Where the older server answers. With OLD_SERVER_CMD this server also starts and stops it (Dockerfile).
OLD_SERVER = os.environ.get("OLD_SERVER", "http://127.0.0.1:3001")
OLD_SERVER_CMD = os.environ.get("OLD_SERVER_CMD", "")
CLERK_SECRET_KEY = os.environ.get("CLERK_SECRET_KEY", "")
CLERK_PUBLISHABLE_KEY = os.environ.get("CLERK_PUBLISHABLE_KEY", "")
# The public key that checks sign-ins. Without it, it is read from Clerk once an hour.
CLERK_JWT_KEY = os.environ.get("CLERK_JWT_KEY", "")
# Phone alerts: the site's own keys, and the secret of a scheduler on hosts that sleep. Without the keys alerts are off.
VAPID_PUBLIC_KEY = os.environ.get("VAPID_PUBLIC_KEY", "")
VAPID_PRIVATE_KEY = os.environ.get("VAPID_PRIVATE_KEY", "")
VAPID_SUBJECT = os.environ.get("VAPID_SUBJECT", "")
ALERTS_RUN_SECRET = os.environ.get("ALERTS_RUN_SECRET", "")
# Who runs the site, as in api-server/src/routes/library.ts: always in, and their invitations never run out.
ADMIN_USER_IDS = {i.strip() for i in os.environ.get("ADMIN_USER_IDS", "").split(",") if i.strip()}
ADMIN_EMAILS = {e.strip().lower() for e in os.environ.get("ADMIN_EMAILS", "").split(",") if e.strip()}
# How many people can be in before invitation codes stop working. The owner can always let in more.
BETA_PLACES = int(os.environ.get("BETA_PLACES", "100"))
DOMAIN = os.environ.get("DOMAIN", "traderboard.io")
# A copy of the site on someone's own computer. There the letters to our mailbox are written into the log.
AT_HOME = DOMAIN.split(":")[0] == "localhost"
# Where messages from the Contact page and the Feedback button arrive (contact.py), and a note about every new subscriber (newsletter.py).
# The site never gives it away; the address on the About page stands in trader-behavior/src/lib/company.ts.
CONTACT_EMAIL = os.environ.get("CONTACT_EMAIL", "").strip()
# The mailbox that sends those messages and writes "your place is ready". Without it the Contact page and the newsletter are closed, and the Admin page offers to write by hand.
SMTP_HOST = os.environ.get("SMTP_HOST", "smtp.hostinger.com")
SMTP_PORT = int(os.environ.get("SMTP_PORT", "465"))
SMTP_USER = os.environ.get("SMTP_USER", "")
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")
# CoinGecko's paid plan, for the Fundamentals page. Without a key its free service is used.
COINGECKO_KEY = os.environ.get("COINGECKO_KEY", "")
# "on": CoinGecko's free service stays beside CoinMarketCap. Only for a site that doesn't charge its customers.
COINGECKO_FREE = os.environ.get("COINGECKO_FREE", "")
# CoinMarketCap's key, itself or in a text file, which is read again each time. With it CoinMarketCap gives the prices.
COINMARKETCAP_KEY = os.environ.get("COINMARKETCAP_KEY", "")
COINMARKETCAP_KEY_FILE = os.environ.get("COINMARKETCAP_KEY_FILE", "")
# "off": never ask other websites for prices (tests without a network).
COIN_PRICES = os.environ.get("COIN_PRICES", "")
