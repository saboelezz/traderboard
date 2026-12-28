"""The bell at the top of the site: what a customer should know, worked out from their own data each time it is asked for.
Only what they have seen, put away or switched off is stored. It never says anything about the market.

Sentences travel in English with their values apart, as in coverage.py. A value the site must write itself is marked with
what it is: {"money": -527.4}, {"hours": 30} or {"day": "2026-12-14"}."""
import hashlib
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer, asked_json
from .auth import signed_in, viewer
from .clock import DAY_MS, Clock, from_ms, iso, now_ms, request_clock, to_ms
from .coverage import Said, read_coverage, says
from .currency import asked_currency
from .long_open import open_too_long
from .periods import add_days
from .plan import MOST_NOTES, open_against, read_plan, reminders, sentence
from .trades import FIELDS, load_trades, prepared

router = APIRouter()
Note = dict[str, Any]
# In the order of the Settings page. Each can be switched off there.
KINDS = ("connection", "gaps", "plan", "long_open", "liquidation", "new_trades", "review", "reply", "import")
FORCED_DAYS, NEW_DAYS, REPLY_DAYS, REMIND_AFTER = 14, 3, 30, 7
MOST_ASKED = 100


def note(id: str, kind: str, tone: str, title: Said, text: Said, href: str, at: str | None = None, **more: Any) -> Note:
    """`id` stays the same as long as it is about the same thing, so what was put away does not come back."""
    return {"id": id, "kind": kind, "tone": tone, "title": title, "text": text, "href": href, "at": at, **more}


def about_connections(found: dict[str, Any]) -> list[Note]:
    return [note(f"connection:{s['exchange']}:{s['market']}:{(s['since'] or '')[:10]}", "connection", "bad", says("A connection has stopped"),
                 says("New trades from {exchange} are not arriving. Check the connection on the Import page.", exchange=s["exchange"]), "/import", s["since"]) for s in found["stopped"]]


def about_gaps(found: dict[str, Any]) -> list[Note]:
    """One note for all gaps. It comes back when something about them changes. Files start where the customer began them, which is no gap."""
    gaps = [i for i in found["items"] if i["group"] != "balance" and i["state"] in ("part", "reading", "refused") and not i["id"].endswith(":files")]
    if not gaps:
        return []
    sign = hashlib.sha1(",".join(f"{i['id']}:{i['state']}" for i in gaps).encode()).hexdigest()[:12]
    return [note(f"gaps:{sign}", "gaps", "info", says("What your data covers"), says("These are not in your numbers. Everything you see is as the exchange gives it."), "/health",
                 gaps=[{k: i[k] for k in ("id", "exchange", "group", "name", "state", "since")} for i in gaps])]


def about_plan(found: list[dict[str, Any]]) -> list[Note]:
    """`found`: what plan.reminders() gives. A trade that goes past another rule later is a new note."""
    return [note(f"plan:{r['rule']}:{r['exchange']}:{r['symbol']}:{r['openedAt']}", "plan", "info", says("A gentle reminder of your plan"), sentence(r), "/my-strategy",
                 r["openedAt"] if r["rule"] not in ("max_loss", "max_hold") else None) for r in found[:MOST_NOTES]]


def about_long_open(found: dict[str, Any]) -> list[Note]:
    return [note(f"long_open:{t['exchange']}:{t['symbol']}:{t['openedAt']}", "long_open", "warn", says("Open longer than your winners"),
                 says("{symbol} has been open for {time}. 9 in 10 of your winning futures trades had closed by {limit}.", symbol=t["symbol"],
                      time={"hours": t["hoursOpen"]}, limit={"hours": found["limitHours"]}) if t["upToDate"] else
                 says("{symbol} still looks open after {time}. Already closed? Import your latest trades.", symbol=t["symbol"], time={"hours": t["hoursOpen"]}),
                 f"/trade/{t['id']}", None) for t in found["open"]]


def about_liquidations(trades: list[dict[str, Any]]) -> list[Note]:
    return [note(f"liquidation:{t['symbol']}:{iso(t['opened_ms'])}", "liquidation", "warn", says("Liquidations"),
                 says("{symbol} was liquidated. Result: {net}.", symbol=t["symbol"], net={"money": t["net"]}), f"/trade/{t['id']}", iso(t["closed_ms"]))
            for t in trades if t["net"] is not None]


def about_new_trades(rows: list[Any], today: str) -> list[Note]:
    """`rows`: how many trades arrived from each exchange on each day."""
    return [note(f"new_trades:{r['exchange']}:{r['day']}", "new_trades", "good", says("New trades arrived"),
                 says("Trades added from {exchange}: {n}.", exchange=r["exchange"], n=r["n"]), "/trades", iso(to_ms(r["at"]))) for r in rows if r["day"] <= today]


def finished_periods(today: str) -> list[tuple[str, str, str, int]]:
    """The last whole week (from Sunday, as on the Review page) and month, and how many days each stays in the bell."""
    day = datetime.fromisoformat(today)
    sunday = add_days(today, -((day.weekday() + 1) % 7))
    first = today[:8] + "01"
    last = add_days(first, -1)
    return [("week", add_days(sunday, -7), add_days(sunday, -1), 7), ("month", last[:8] + "01", last, 14)]


def about_reviews(trades: list[dict[str, Any]], clock: Clock, today: str) -> list[Note]:
    notes = []
    for kind, start, end, days in finished_periods(today):
        done = [t for t in trades if start <= t["day"] <= end and t["net"] is not None]
        if done and today <= add_days(end, days):
            values = {"from": {"day": start}, "to": {"day": end}, "n": len(done), "net": {"money": sum(t["net"] for t in done)}}
            notes.append(note(f"review:{kind}:{start}", "review", "info", says("Your week is ready to review" if kind == "week" else "Your month is ready to review"),
                              says("{from} – {to}. Finished trades: {n}. Result after fees: {net}.", **values), f"/review?from={start}&to={end}",
                              iso(to_ms(clock.start_of_day(add_days(end, 1))))))
    return notes


def about_replies(rows: list[Any]) -> list[Note]:
    return [note(f"reply:{r['id']}:{to_ms(r['replied_at'])}", "reply", "good", says("We answered your message"), says("“{start}”", start=r["reply"][:140] + ("…" if len(r["reply"]) > 140 else "")),
                 "/feedback", iso(to_ms(r["replied_at"]))) for r in rows]


def about_import(last_added: int | None, connected: bool, now: int) -> list[Note]:
    """Only for customers who add files themselves. Again after another week."""
    days = (now - last_added) // DAY_MS if last_added is not None else 0
    if connected or days < REMIND_AFTER:
        return []
    return [note(f"import:{iso(last_added)[:10]}:{days // REMIND_AFTER}", "import", "info", says("Time to update your trades"),
                 says("Days since you last added trades: {n}. Import your latest file, or connect the exchange so they arrive by themselves.", n=days), "/import")]


async def notes_for(pool: Any, user: str, clock: Clock, currency: str, off: set[str], now: int) -> tuple[list[Note], str]:
    today, day_start = clock.day(now), clock.start_of_day
    notes: list[Note] = []
    if not {"connection", "gaps"} <= off:
        found = await read_coverage(pool, user, now)
        notes += about_connections(found) + about_gaps(found)
    if "plan" not in off and (plan := await read_plan(pool, user)):
        notes += about_plan(reminders(plan, (await open_against(pool, user, plan, clock, now))[0]))
    if "long_open" not in off:
        notes += about_long_open(await open_too_long(pool, user, datetime.now(timezone.utc)))
    if "liquidation" not in off:
        rows = await pool.fetch(f"select {FIELDS} from trades where user_id = $1 and liquidated and not is_open and closed_at >= $2 order by closed_at desc limit 5", user, from_ms(now - FORCED_DAYS * DAY_MS))
        forced, currency = await prepared(rows, clock, currency)
        notes += about_liquidations(forced)
    if "review" not in off:
        periods = finished_periods(today)
        trades, currency = await load_trades(pool, user, day_start(min(p[1] for p in periods)), day_start(add_days(max(p[2] for p in periods), 1)), clock, currency)
        notes += about_reviews(trades, clock, today)
    if "new_trades" not in off:
        notes += about_new_trades(await pool.fetch("""select exchange, to_char(created_at at time zone $3, 'YYYY-MM-DD') as day, count(*) as n, max(created_at) as at from trades
            where user_id = $1 and created_at >= $2 group by 1, 2""", user, day_start(add_days(today, 1 - NEW_DAYS)), clock.zone), today)
    if "reply" not in off:
        notes += about_replies(await pool.fetch("select id, reply, replied_at from feedback where user_id = $1 and reply is not null and replied_at >= $2", user, from_ms(now - REPLY_DAYS * DAY_MS)))
    if "import" not in off:
        row = await pool.fetchrow("""select (select max(created_at) from trades where user_id = $1) as added, exists (select from exchange_links where user_id = $1) as connected""", user)
        notes += about_import(to_ms(row["added"]) if row["added"] else None, row["connected"], now)
    return [n for n in notes if n["kind"] not in off], currency


def in_order(notes: list[Note]) -> list[Note]:
    """What needs doing first, then the newest. What has no moment of its own comes last."""
    newest = sorted(notes, key=lambda n: n["at"] or "", reverse=True)
    return sorted(newest, key=lambda n: n["read"] or n["tone"] not in ("bad", "warn"))


@router.get("/api/notifications")
async def notifications(request: Request, user: str = Depends(viewer)) -> Response:
    pool = request.app.state.pool
    off = set(await pool.fetchval("select notifications_off from settings where user_id = $1", user) or ())
    notes, currency = await notes_for(pool, user, request_clock(request), asked_currency(request), off, now_ms())
    marks = {r["note"]: r for r in await pool.fetch("select note, read_at, hidden_at from notification_marks where user_id = $1", user)}
    shown = [{**n, "read": n["id"] in marks} for n in notes if n["id"] not in marks or marks[n["id"]]["hidden_at"] is None]
    return answer(request, {"notes": in_order(shown), "unread": sum(not n["read"] for n in shown), "kinds": KINDS, "off": [k for k in KINDS if k in off]}, currency=currency, cache="no-store")


def asked_change(body: Any) -> dict[str, Any] | None:
    """{"read": [ids], "hide": [ids], "off": [kinds]}, any of them. None when something makes no sense."""
    if not isinstance(body, dict) or not body or not set(body) <= {"read", "hide", "off"}:
        return None
    for value in body.values():
        if not isinstance(value, list) or len(value) > MOST_ASKED or not all(isinstance(v, str) and 0 < len(v) <= 200 for v in value):
            return None
    return None if set(body.get("off", ())) - set(KINDS) else body


@router.post("/api/notifications")
async def change_notifications(request: Request, user: str = Depends(signed_in)) -> Response:
    change, pool = asked_change(await asked_json(request)), request.app.state.pool
    if change is None:
        return answer(request, {"error": "This can't be saved."}, 400)
    if "off" in change:
        await pool.execute("""insert into settings (user_id, notifications_off) values ($1, $2)
            on conflict (user_id) do update set updated_at = now(), notifications_off = excluded.notifications_off""", user, sorted(set(change["off"])))
    for name, hidden in (("read", False), ("hide", True)):
        if change.get(name):
            await pool.execute("""insert into notification_marks (user_id, note, read_at, hidden_at) select $1, n, now(), case when $3 then now() end from unnest($2::text[]) n
                on conflict (user_id, note) do update set hidden_at = coalesce(notification_marks.hidden_at, excluded.hidden_at)""", user, list(dict.fromkeys(change[name])), hidden)
    # Long after a note is gone, its mark says nothing.
    await pool.execute("delete from notification_marks where user_id = $1 and read_at < now() - interval '400 days'", user)
    return answer(request, {"ok": True})
