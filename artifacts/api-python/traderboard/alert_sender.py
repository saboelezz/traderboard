"""Sends the phone alerts when their time has come, in the customer's own time zone. Safe to run often and in more than one place: each
alert is claimed in the table alert_log before it is sent, so it never goes out twice."""
import asyncio
import logging
from typing import Any

from .alert_text import check_in_message, import_message, long_open_message, pattern_message, plan_message
from .check_in import todays_patterns
from .clock import Clock, from_ms, now_ms, to_ms
from .long_open import open_too_long
from .plan import open_against, read_plan, reminders
from .push import Sender, send

log = logging.getLogger("traderboard")
KINDS = ("check_in", "pattern", "import")  # with a time and days of their own
# An alert still goes out this long after its time, in case the server was asleep.
LATE_MINUTES = 60


def due(plan: Any, clock: Clock, now: int) -> list[str]:
    """The alerts whose time has come. Times are "HH:MM"; days are bits, the first is Sunday."""
    minute, today = clock.minute(now), 1 << clock.weekday(now)

    def late(time: str) -> int:
        return minute - 60 * int(time[:2]) - int(time[3:])

    return [k for k in KINDS if plan[f"{k}_time"] and plan[f"{k}_days"] & today and 0 <= late(plan[f"{k}_time"]) < LATE_MINUTES]


async def send_to(pool: Any, user: str, message: dict[str, str], sender: Sender) -> dict[str, int]:
    """To every device of a customer, forgetting those whose browser no longer wants alerts."""
    devices = await pool.fetch("select id, endpoint, p256dh, auth from push_devices where user_id = $1", user)
    results = await asyncio.gather(*(send(d, message, sender) for d in devices))
    sent, gone = ([d["id"] for d, r in zip(devices, results) if r == what] for what in ("sent", "gone"))
    await pool.execute("delete from push_devices where id = any($1::int[])", gone)
    await pool.execute("update push_devices set last_sent_at = now() where id = any($1::int[])", sent)
    return {"devices": len(devices), "sent": len(sent), "gone": len(gone), "failed": len(devices) - len(sent) - len(gone)}


async def _message(pool: Any, row: Any, kind: str, clock: Clock, now: int) -> dict[str, str] | None:
    if kind == "check_in":
        return check_in_message(row["language"])
    if kind == "pattern":
        return pattern_message(row["language"], await todays_patterns(pool, row["user_id"], clock, now))
    added = await pool.fetchval("select max(created_at) from trades where user_id = $1", row["user_id"])
    return import_message(row["language"], to_ms(added) if added else None, now)


async def _send_timed(pool: Any, row: Any, kind: str, clock: Clock, sender: Sender, now: int) -> int:
    """How many devices it reached, or -1 when there was nothing worth saying today."""
    claim = await pool.fetchval("insert into alert_log (user_id, kind, local_date) values ($1, $2, $3) on conflict do nothing returning id", row["user_id"], kind, clock.day(now))
    if claim is None:
        return 0
    message = await _message(pool, row, kind, clock, now)
    reached = (await send_to(pool, row["user_id"], message, sender))["sent"] if message else -1
    await pool.execute("update alert_log set delivered = $2 where id = $1", claim, reached)
    return reached


async def _claim(pool: Any, user: str, trades: dict[str, dict[str, Any]]) -> list[str]:
    """Those of these alerts, by their kind, that never went out before."""
    return [r["kind"] for r in await pool.fetch("""insert into alert_log (user_id, kind, local_date) select $1, kind, day from unnest($2::text[], $3::text[]) as t(kind, day)
        on conflict do nothing returning kind""", user, list(trades), [t["openedAt"][:10] for t in trades.values()])]


async def _send_plan(pool: Any, user: str, language: str | None, clock: Clock, sender: Sender, now: int) -> int:
    """Once for each trade and rule of the customer's own plan, all new ones in one message."""
    if not await pool.fetchval("select exists (select from push_devices where user_id = $1)", user) or not (plan := await read_plan(pool, user)):
        return 0
    found = reminders(plan, (await open_against(pool, user, plan, clock, now))[0])
    trades = {f"plan:{r['rule']}:{r['exchange']}:{r['symbol']}:{r['openedAt']}": r for r in found}
    claimed = await _claim(pool, user, trades) if trades else []
    message = plan_message([r for kind, r in trades.items() if kind in claimed], language)
    if not message:
        return 0
    reached = (await send_to(pool, user, message, sender))["sent"]
    await pool.execute("update alert_log set delivered = $3 where user_id = $1 and kind = any($2::text[])", user, claimed, reached)
    return reached


async def _send_long_open(pool: Any, user: str, sender: Sender, now: int) -> int:
    """Once about each connected futures trade that ran past the limit, all new ones in one message."""
    if not await pool.fetchval("""select exists (select from push_devices where user_id = $1)
            and exists (select from trades where user_id = $1 and is_open and instrument_type = 'futures')""", user):
        return 0
    found = await open_too_long(pool, user, from_ms(now))
    # Remembered by what it is and not by its number: a new reading of the exchange may store the trade again.
    trades = {f"long_open:{t['exchange']}:{t['symbol']}:{t['openedAt']}": t for t in found["open"] if t["upToDate"]}
    if not trades:
        return 0
    claimed = await _claim(pool, user, trades)
    message = long_open_message(await pool.fetchval("select language from settings where user_id = $1", user), {**found, "open": [t for kind, t in trades.items() if kind in claimed]})
    if not message:
        return 0
    reached = (await send_to(pool, user, message, sender))["sent"]
    await pool.execute("update alert_log set delivered = $3 where user_id = $1 and kind = any($2::text[])", user, claimed, reached)
    return reached


async def send_due(pool: Any, sender: Sender, now: int | None = None) -> dict[str, int]:
    now = now or now_ms()
    rows = await pool.fetch("""select a.*, s.language from alert_settings a left join settings s using (user_id)
        where a.check_in_time is not null or a.pattern_time is not null or a.import_time is not null or a.long_open or a.plan_drift""")
    done = {"checked": len(rows), "sent": 0, "skipped": 0}
    for row in rows:
        # One customer's trouble must not cost the others their alerts, nor one alert the next.
        try:
            clock = Clock(row["time_zone"])
            kinds = due(row, clock, now)
        except Exception:
            log.exception("Alerts could not be checked")
            continue
        jobs = [_send_timed(pool, row, kind, clock, sender, now) for kind in kinds]
        if row["long_open"]:
            jobs.append(_send_long_open(pool, row["user_id"], sender, now))
        if row["plan_drift"]:
            jobs.append(_send_plan(pool, row["user_id"], row["language"], clock, sender, now))
        for reached in await asyncio.gather(*jobs, return_exceptions=True):
            if isinstance(reached, BaseException):
                log.error("An alert could not be sent", exc_info=reached)
            else:
                done["sent"] += max(0, reached)
                done["skipped"] += reached < 0
    return done


async def every_minute(pool: Any, sender: Sender) -> None:
    while True:
        try:
            await send_due(pool, sender)
        except Exception:
            log.exception("The alerts could not be checked")
        await asyncio.sleep(60)
