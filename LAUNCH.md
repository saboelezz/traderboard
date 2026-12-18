# Launching TraderBoard

TraderBoard runs as **one program** (website + API together) with **one PostgreSQL database**. The database tables are created automatically the first time it starts. The files that make this work are already in this folder:

- `Dockerfile`: how to build and start the program. Any modern host can use it.
- `render.yaml`: tells Render to create the program and its database together.
- `lib/db/drizzle/`: the database setup the program applies on start.

The simplest path is **GitHub → Render**, below. Every later update is then just "push to GitHub".

---

## 1. Put the code on GitHub

This folder is already linked to the GitHub repository `saboelezz/traderboard`. The changes need to be committed and pushed (Claude can do this for you when you say so).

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
| `CONTACT_EMAIL` | the address customers write to about their data (shown on the privacy page) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | from step 3 |
| `VAPID_SUBJECT` | `mailto:` followed by an address of yours, e.g. `mailto:support@yourdomain.com` |

4. Confirm. Render builds the program (about 5 to 10 minutes) and creates the database in Frankfurt, the closest region to Saudi Arabia. Both are small paid plans; check render.com/pricing for the current price.
5. Open the address Render gives you (`https://traderboard-....onrender.com`).

## 5. Try it yourself

Sign up, import a trade file, add a trade by hand, write a daily note, open the Review page, and in Settings turn on phone alerts and send a test alert to your phone. On iPhone, first add the site to the Home Screen.

## 6. Your own domain and live sign-in

1. Buy a domain (e.g. `traderboard.sa` or `.com`).
2. Render → your service → **Settings → Custom Domains**: add it and create the DNS records Render shows, at the place you bought the domain.
3. Clerk → create the **Production** instance and add your domain. When Clerk asks how to connect the domain, choose the **proxy** option and enter `https://YOUR-DOMAIN/api/__clerk`. (The program already passes sign-in through that address, so Clerk needs no extra DNS records.)
4. Copy the live keys (`pk_live_...`, `sk_live_...`) into Render → your service → **Environment**, replacing the test keys. Render restarts the program.

## 7. Before you invite customers

- Have a lawyer review the **Privacy policy** and **Terms** pages (`/privacy`, `/terms`). They describe what the site actually does, but they are drafts.
- Check that `CONTACT_EMAIL` is right.
- Customers can delete their account and all their data in **Settings → Your account and data**.

---

## Updating the site later

Push to GitHub; Render rebuilds and restarts by itself.

If a database table changes, a new setup file must be made and pushed with it: `pnpm --filter @workspace/db generate`. The program applies it on its next start.

## All settings

| Setting | Needed | Meaning |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL address (Render fills it in) |
| `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | yes | sign-in |
| `CONTACT_EMAIL` | yes | shown on the privacy and terms pages |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | for alerts | without them, phone alerts are simply off |
| `ALERTS_RUN_SECRET` | only on hosts that sleep | lets a scheduler call `POST /api/alerts/run` |
| `CLERK_PROXY` | no | set to `off` to connect Clerk by DNS records instead of the proxy |
| `PORT`, `SITE_DIR`, `MIGRATIONS_DIR` | no | already set in the Dockerfile |

## Other hosts

The `Dockerfile` also works on Railway, Fly.io or your own server. Give it a PostgreSQL database and the same settings. The program listens on `PORT` (3000 unless the host sets another) and answers health checks at `/api/healthz`.
