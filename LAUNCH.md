# Launching TraderBoard

TraderBoard runs as **one program** (website + API together) with **one PostgreSQL database**. The database tables are created automatically the first time it starts. The files that make this work are already in this folder:

- `Dockerfile`: how to build and start the program. Any modern host can use it. It starts two servers together: the Python one that visitors reach, and the older one it still passes some requests to (`artifacts/api-python/README.md`).
- `render.yaml`: tells Render to create the program and its database together.
- `lib/db/drizzle/`: the database setup the program applies on start.

The simplest path is **GitHub → Render**, below. Every later update is then just "push to GitHub".

---

## 1. Put the code on GitHub

This folder is already linked to the GitHub repository `saboelezz/traderboard`. It is public, so anyone can read the code; keys, passwords and trades are never in it. To hide the code later: GitHub → the repository → **Settings → General → Danger Zone → Change visibility**. The changes need to be committed and pushed (Claude can do this for you when you say so).

## 2. Sign-in: create a Clerk account (free to start)

1. Go to clerk.com, sign up, and create an application. Choose how customers sign in (email, Google, ...).
2. Copy the two keys it shows: the **Publishable key** (`pk_test_...`) and the **Secret key** (`sk_test_...`).

Start with these test keys. Switching to live keys comes in step 6, once you have your own domain.

## 3. Phone alerts: make the keys

On your computer, in this folder, run:

```
node artifacts/api-server/scripts/alert-keys.mjs
```

It prints `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `ALERTS_RUN_SECRET`. Keep them somewhere safe. **Never change the VAPID keys later**: every phone would have to turn alerts on again. (`ALERTS_RUN_SECRET` is not needed on Render, because the program stays on.)

## 4. Create the site on Render

1. Go to render.com and sign in with your GitHub account.
2. Choose **New → Blueprint** and pick the `traderboard` repository. Render reads `render.yaml`.
3. It asks for these values:

| Setting | What to enter |
|---|---|
| `CLERK_PUBLISHABLE_KEY` | from step 2 |
| `CLERK_SECRET_KEY` | from step 2 |
| `ADMIN_EMAILS` | the email address you sign in with. That account sees the **Admin** page, where customers' comments arrive |

4. Confirm. Render builds the program (about 5 to 10 minutes) and creates the database in Frankfurt, the closest region to Saudi Arabia. Both are on the **free** plan, for a test copy: the site sleeps after 15 quiet minutes, and Render deletes the free database some time after 30 days, without a backup. Before launch take the two `plan: free` lines out of `render.yaml`; the smallest paid plans were 7 and 6 US dollars a month in December 2026. Then also add, under **Environment**: `CONTACT_EMAIL`, `SERVER_IPS` (step 5), the `VAPID_...` keys from step 3 with `VAPID_SUBJECT` (`mailto:` and an address of yours), and `COINMARKETCAP_KEY`.
5. Open the address Render gives you (`https://traderboard-....onrender.com`).

## 5. Try it yourself

**Binance needs fixed addresses.** Render sends from shared ranges (512 addresses in Frankfurt, seen in December 2026 under **Connect → Outbound IP Addresses**), and a Binance key with futures only accepts single addresses. So Binance futures customers can't connect to a site on Render's normal plans. Fixed addresses of your own (**Networking → Dedicated IPs**) cost 100 US dollars a month there, on the Pro plan of 25 US dollars a month; a server of your own is the cheaper way (**Your own server** below). Put the fixed addresses into the `SERVER_IPS` setting, separated by commas. The test copy works without this: bring your account in from a file, below.

Then write a comment with the **Feedback** button at the top, open **Admin** in the menu, and answer it. Connect one exchange with a read-only key, to be sure the exchange accepts requests from the server's country.

Sign up, import a trade file, add a trade by hand, write a daily note, open the Review page, and in Settings turn on phone alerts and send a test alert to your phone. On iPhone, first add the site to the Home Screen.

**Bring your own account from the preview on your computer.** Sign up on the new site with an address that is in `ADMIN_EMAILS`, open **Admin** and choose the packed account file under **Bring in an account**. It fills only the account you are signed in with. The file is made on your computer, with the preview open, from the folder `artifacts/api-python`:

```
DATABASE_URL=postgres://... python scripts/pack_account.py user_XXXX my-account.tb.gz
```

It holds private trades and payments: keep it off GitHub and out of shared folders. Keys of connected exchanges are not in it, so connect your exchange again on the new site; it adds only what is missing.

**The demo account needs nothing.** "See an example account" on the front page opens invented trades that anyone can look at, without signing in, and nobody can change.

**Demo data in an account of its own.** `scripts/demo-data.mjs` fills one account with six months of an invented crypto trader (Binance spot, Bybit futures, Riyadh time) whose habits cost money, plus day notes. Use a separate demo account, not your own: find its user ID in Clerk → **Users** (it starts with `user_`), then run, from the project folder:

```
node scripts/demo-data.mjs user_XXXX > demo.sql
psql "YOUR_DATABASE_URL" -f demo.sql
```

Running it again replaces the earlier demo trades. Add `--replace-all` to also delete everything else in that account first. The data ends on the day you run it, so run it again before a demo.

## 6. Your own domain and live sign-in

1. Buy a domain (e.g. `traderboard.sa` or `.com`).
2. Render → your service → **Settings → Custom Domains**: add it and create the DNS records Render shows, at the place you bought the domain.
3. Clerk → create the **Production** instance and add your domain. When Clerk asks how to connect the domain, choose the **proxy** option and enter `https://YOUR-DOMAIN/api/__clerk`. (The program already passes sign-in through that address, so Clerk needs no extra DNS records.)
4. Copy the live keys (`pk_live_...`, `sk_live_...`) into Render → your service → **Environment**, replacing the test keys. Render restarts the program.

## 7. Before you invite customers

- The log on Render must not show a warning about a test key, `CONTACT_EMAIL`, `ADMIN_EMAILS` or `SERVER_IPS` when the program starts.
- On Render, check that the database is on a paid plan with backups, and know how to restore one.
- Use a free uptime service to check `https://YOUR-DOMAIN/api/healthz` every few minutes and email you when it fails.
- Payments are not built. The site shows three plans (Starter $9, Active $19, Pro $39 a month; `PlanCards.tsx`) and says everything is free during the beta. No feature is locked by plan yet.
- Have a lawyer review the **Privacy policy** and **Terms** pages (`/privacy`, `/terms`). They describe what the site actually does, but they are drafts.
- Check that `CONTACT_EMAIL` is right.
- **Before you sell, get these in writing** (an e-mail that says yes is enough; keep it):
  - **CoinLore** (stand-in for market sizes): its data page allows commercial websites with credit, its general terms are stricter.
  - **Binance, Bybit, Bitstamp and Coinbase** (past prices, also drawn on a trade's page): showing their prices on a paid site may need their agreement. Bitstamp has a data licence to sign.
  - **Reuters**: showing its own headlines needs a paid contract with Reuters. Until then the site only links to Reuters, AP, Bloomberg, the Financial Times and the Wall Street Journal.
  - Ask your lawyer to look once at the page News: headlines of other outlets, each with a link to the outlet's own page. `NEWS_OFF=world` switches them off.
- **CoinGecko** (market sizes on the Market Fundamentals page): the free service works without a key, but it allows only a few questions a minute, and its pricing page lists a commercial licence only from the **Basic** plan on (35 US dollars a month, 29 when paid yearly; seen in December 2026). Take that plan before you charge customers, make a key there, and put it in the `COINGECKO_KEY` setting on Render. Only a key of a paid plan works; leave the setting empty until then.
  - **CoinMarketCap** avoids that cost: put its free key in `COINMARKETCAP_KEY` and the site reads its prices there instead, live while somebody looks and slower when the month's free allowance runs low. Its commercial terms (read December 2026) allow a paid site if its name and link are shown, which the site does. They also forbid to "aggregate" its data for others, without saying whether sums such as the size of the whole market count. Before you charge customers, ask legal@coinmarketcap.com whether a page like Market Fundamentals is fine on the free plan. The plan is meant for sites with up to 100,000 visitors a month.
- The company name is **Basira Business Solutions LLC**. The pages take it from `artifacts/trader-behavior/src/lib/company.ts`; `artifacts/trader-behavior/index.html` names it once more, for search engines and shared links. The privacy and terms texts in other languages do not name it yet.
- Customers can delete their account and all their data in **Settings → Your account and data**.

---

## Updating the site later

Push to GitHub; Render rebuilds and restarts by itself when GitHub is connected there, otherwise press **Manual Deploy**. On your own server, run the update line under **Your own server**.

If a database table changes, a new setup file must be made and pushed with it: `pnpm --filter @workspace/db generate`. The program applies it on its next start.

## All settings

| Setting | Needed | Meaning |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL address (Render fills it in) |
| `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | yes | sign-in |
| `CONTACT_EMAIL` | yes | shown on the privacy and terms pages |
| `ADMIN_EMAILS` | yes | who can read and answer customers' comments: verified sign-in addresses, separated by commas. `ADMIN_USER_IDS` does the same with Clerk user IDs |
| `SERVER_IPS` | for Binance futures | the server's outgoing addresses, shown to customers who make a Binance key |
| `BETA_PLACES` | no | how many people can be in before invite codes stop working (100) |
| `SMTP_USER`, `SMTP_PASSWORD` | for the email to people who wait | the site's mailbox and its password. `SMTP_HOST` and `SMTP_PORT` are Hostinger's unless you set them (`smtp.hostinger.com`, 465) |
| `DOMAIN` | no | the site's address in that email (`traderboard.io`) |
| `DATABASE_CONNECTIONS` | no | most database connections at once (10) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | for alerts | without them, phone alerts are simply off |
| `EXCHANGE_KEYS_SECRET` | for automatic exchange updates | locks the read-only keys customers connect; Render makes one for you. Never change it: customers would have to connect again. Without it, keys are never stored and customers import by file or one-time key |
| `COINGECKO_KEY` | no | key of a paid CoinGecko plan, for the Market Fundamentals page. Without it and without the next key, its free service is used, which a paid site may not do |
| `COINMARKETCAP_KEY` | before you charge customers | the free key of your CoinMarketCap account, for prices and sizes of coins. Not needed with a paid CoinGecko plan |
| `COINGECKO_FREE` | no | `on` keeps CoinGecko's free service as the second source beside CoinMarketCap. **Take it away before you charge customers**: a paid site may not use the free service |
| `NEWS_OFF` | no | news sources to leave out: ids from `artifacts/api-server/src/lib/news.ts`, separated by commas; `world` leaves out the headlines of all news outlets |
| `NEWS_ALLOWED` | no | news outlets that agreed **in writing** to be shown on a paid site: ids from the same file, separated by commas. Without it the page shows official sources, and only headlines with a link of the others |
| `ALERTS_RUN_SECRET` | only on hosts that sleep | lets a scheduler call `POST /api/alerts/run` |
| `CLERK_PROXY` | no | set to `off` to connect Clerk by DNS records instead of the proxy |
| `PORT`, `SITE_DIR`, `MIGRATIONS_DIR` | no | already set in the Dockerfile |

## Who gets in (invitations)

TraderBoard opens by invitation. Whoever signs up sees a thank-you page and waits; both servers refuse everything else. There are two ways in:

- **You let them in**: **Admin → Waiting list → Let in**. This also works when every place is taken.
- **An invite code** from someone who is in: account menu → **Invite friends**. Everyone has 3 invites, yours never run out. Codes stop working when `BETA_PLACES` people are in.

Whoever used the site before invitations stays in, and so do admins. The example accounts, the library, the strategies and About stay open to everyone.

**The email "your place is ready"** needs a mailbox: put its address and password into `SMTP_USER` and `SMTP_PASSWORD`. Without them the Admin page says so and offers a ready-made email to send yourself.

**Clerk's test keys allow 100 people in all, and people on the waiting list count too.** Use the live keys (step 6) before you share the list widely.

## Customers' comments

Every page has a **Feedback** button. Comments arrive on the **Admin** page, where you can answer and mark them in progress or done; the customer sees the answer on the Feedback page. When something new arrives, admins see "new comment" in the top bar. No email is sent.

## Connected exchanges (automatic updates)

Customers can connect Binance or Bybit with a key that can only read. The site checks it before keeping it, refusing any key that can withdraw, transfer or trade on spot, and then reads new trades every two minutes.

**Binance futures:** Binance shows futures trades only to keys with "Enable Futures" switched on, and allows that only on keys limited to fixed IP addresses. Customers must therefore enter your server's outgoing addresses when they make the key. `SERVER_IPS` holds them, and the site shows them to customers. Your own server has one fixed address, and its setup fills it in; Render's normal plans have none (step 5). Bybit keys and Binance spot keys don't need this.

## MetaTrader (automatic updates)

Customers put a small add-on in their own MetaTrader. It sends their trades to `POST /api/metatrader/feed` with a personal code from My Data.

- The source is `artifacts/trader-behavior/public/metatrader/TraderBoard.mq5`, one file for both versions. Customers download the compiled files beside it: `TraderBoard.ex5` (MetaEditor of MetaTrader 5) is there; `TraderBoard.ex4` is not yet (save the source as `TraderBoard.mq4`, MetaEditor of MetaTrader 4), so `MetaTraderLive.tsx` leads MetaTrader 4 customers to the report.
- Compile again after every change of the source, and try it on a demo account.
- It needs `EXCHANGE_KEYS_SECRET`, like the connected exchanges. No key or password of the customer is stored.

## Your own server (Hostinger VPS)

For the real launch: the server has a fixed address of its own, so Binance futures can connect, and it never sleeps. `docker-compose.yml` and the folder `server/` run the website, its database and the https certificate together.

1. **Buy the VPS** at hostinger.com: plan **KVM 2** (8.99 US dollars a month when paid for 24 months, then 14.99; December 2026), location **Germany**, system **Ubuntu 24.04** without a panel. Never a location in the USA: Binance refuses requests from there.
2. **Point your domain at it:** where you bought the domain, add one **A** record with the server's IPv4 address, and remove other A or AAAA records of the same name. For a first test, the server's own name in the Hostinger panel also works.
3. **Open the server's terminal** in the Hostinger panel and run these, one after the other:

```
git clone https://github.com/saboelezz/traderboard.git /opt/traderboard
cd /opt/traderboard
bash server/setup.sh
```

It asks for the web address, the two Clerk keys, your sign-in e-mail and the e-mail address for customers. Then it installs what is missing, turns on the firewall, starts TraderBoard and sets up a backup every night. The first time takes several minutes; at the end it prints the address of your site.

4. **Save a copy of the file `/opt/traderboard/.env`** in your password manager. Without its `EXCHANGE_KEYS_SECRET`, every customer has to connect their exchange again.
5. Sign up, then bring your account in and connect Binance (step 5 above). Do this in the first days: Hostinger gives the money back within 30 days.

| Later | In the terminal, inside `/opt/traderboard` |
|---|---|
| Update the site after a push to GitHub | wait for the green tick beside the push (all tests, `.github/workflows/tests.yml`), then `git pull && bash server/setup.sh` |
| Change a setting | edit `.env`, then `docker compose up -d` |
| Move to another web address | point its **A** record to the server, wait until it answers, then change `DOMAIN` in `.env`, put the old address and `www.` into `REDIRECT_FROM`, and run `docker compose up -d` |
| See the site's messages | `docker compose logs --tail 100 site` |
| Make a backup now | `bash server/backup.sh` |
| Put a backup back | `bash server/restore.sh backups/traderboard-….dump` |

The newest 14 nightly backups are in `/opt/traderboard/backups`, on the same server. `powershell -File server\fetch-backup.ps1` brings the newest one to your own computer (folder `TraderBoard-backups`, outside Google Drive): it holds customers' trades, so keep it private.

## Other hosts

The `Dockerfile` also works on Railway, Fly.io or any other server. Give it a PostgreSQL database and the same settings. The program listens on `PORT` (3000 unless the host sets another) and answers health checks at `/api/healthz`.
