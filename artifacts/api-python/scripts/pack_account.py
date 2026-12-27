"""Packs one account of a TraderBoard database into a file, to bring it into another one (Admin page, "Bring in an account").

DATABASE_URL=... python scripts/pack_account.py user_XXXX my-account.tb.gz

The file holds private trades and payments: keep it off GitHub and out of shared folders. Keys of connected exchanges,
phones and sign-ins are not in it.
"""
import asyncio
import gzip
import os
import sys

import asyncpg

TABLES = ("trades", "trade_fills", "account_flows", "ledger_totals", "balance_days", "day_notes", "settings", "alert_settings", "notification_marks", "expenses")


async def main(user: str, out: str) -> None:
    db = await asyncpg.connect(os.environ["DATABASE_URL"])
    async with db.transaction(isolation="repeatable_read", readonly=True):
        parts = {t: await db.fetchval(f"select coalesce(json_agg(x), '[]')::text from (select * from {t} where user_id = $1) x", user) for t in TABLES}
        parts["trade_tags"] = await db.fetchval("select coalesce(json_agg(x), '[]')::text from (select g.* from trade_tags g join trades t on t.id = g.trade_id where t.user_id = $1) x", user)
        counts = {t: await db.fetchval(f"select count(*) from {t} where user_id = $1", user) for t in TABLES}
    await db.close()
    text = '{"traderboard":1,"tables":{' + ",".join(f'"{t}":{rows}' for t, rows in parts.items()) + "}}"
    with gzip.open(out, "wb") as f:
        f.write(text.encode())
    print(counts, f"{os.path.getsize(out) / 1e6:.1f} MB")


asyncio.run(main(*sys.argv[1:3]))
