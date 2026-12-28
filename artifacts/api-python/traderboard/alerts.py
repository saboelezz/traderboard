"""Phone alerts on the Settings page: which ones, when, and on which devices."""
import hmac
import re
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from . import push, settings
from .alert_sender import KINDS, send_due, send_to
from .alert_text import trial_message
from .answers import answer, asked_json
from .auth import signed_in, viewer
from .clock import request_clock

router, scheduler = APIRouter(), APIRouter()
NAMES = dict(zip(KINDS, ("checkIn", "pattern", "importReminder")))
START_DAYS = {"check_in": 127, "pattern": 127, "import": 64}  # every day, and Saturday
MOST_DEVICES = 10


EXTRAS = {"longOpen": "long_open", "planDrift": "plan_drift"}  # on or off, with no time of their own


def asked_plan(body: Any) -> dict[str, Any] | None:
    """The columns to save. None when something is missing or makes no sense."""
    if not isinstance(body, dict) or body.keys() - EXTRAS.keys() != set(NAMES.values()) or not all(isinstance(body.get(k, False), bool) for k in EXTRAS):
        return None
    plan = {column: body[k] for k, column in EXTRAS.items() if k in body}
    for kind, name in NAMES.items():
        slot = body[name]
        if not isinstance(slot, dict) or slot.keys() != {"time", "days"}:
            return None
        time, days = slot["time"], slot["days"]
        if type(days) is not int or not 0 <= days <= 127 or not (time is None or isinstance(time, str) and days and re.fullmatch(r"([01][0-9]|2[0-3]):[0-5][0-9]", time)):
            return None
        plan |= {f"{kind}_time": time, f"{kind}_days": days}
    return plan


async def _state(request: Request, user: str, status: int = 200) -> Response:
    pool = request.app.state.pool
    row = await pool.fetchrow("select * from alert_settings where user_id = $1", user)
    plan = {name: {"time": row[f"{k}_time"], "days": row[f"{k}_days"]} if row else {"time": None, "days": START_DAYS[k]} for k, name in NAMES.items()}
    return answer(request, {
        "ready": push.SENDER is not None, "publicKey": push.SENDER.public if push.SENDER else None, "plan": {**plan, **{k: bool(row and row[column]) for k, column in EXTRAS.items()}},
        "timeZone": row["time_zone"] if row else None, "devices": await pool.fetchval("select count(*) from push_devices where user_id = $1", user),
    }, status)


@router.get("/api/alerts")
async def alerts(request: Request, user: str = Depends(viewer)) -> Response:
    return await _state(request, user)


@router.put("/api/alerts/settings")
async def save_plan(request: Request, user: str = Depends(signed_in)) -> Response:
    plan = asked_plan(await asked_json(request))
    if plan is None:
        return answer(request, {"error": "Times must be HH:MM or null, days 1 to 127."}, 400)
    plan["time_zone"] = request_clock(request).zone  # the browser's, so alerts follow the trader's clock
    await request.app.state.pool.execute(f"""insert into alert_settings (user_id, {", ".join(plan)}) values ($1, {", ".join(f"${i + 2}" for i in range(len(plan)))})
        on conflict (user_id) do update set updated_at = now(), {", ".join(f"{c} = excluded.{c}" for c in plan)}""", user, *plan.values())
    return await _state(request, user)


@router.post("/api/alerts/devices")
async def add_device(request: Request, user: str = Depends(signed_in)) -> Response:
    """This browser agreed to receive alerts."""
    asked = await asked_json(request)
    keys = asked.get("keys") if isinstance(asked, dict) else None
    address, public, secret = (asked.get("endpoint"), keys.get("p256dh"), keys.get("auth")) if isinstance(keys, dict) else (None, None, None)
    if not all(isinstance(x, str) for x in (address, public, secret)) or not push.is_push_address(address) or not push.are_device_keys(public, secret):
        return answer(request, {"error": "This is not a browser push subscription."}, 400)
    pool = request.app.state.pool
    if await pool.fetchval("select count(*) from push_devices where user_id = $1 and endpoint <> $2", user, address) >= MOST_DEVICES:
        return answer(request, {"error": f"At most {MOST_DEVICES} devices. Turn alerts off on one first."}, 409)
    # A browser belongs to whoever signed in on it last.
    await pool.execute("""insert into push_devices (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)
        on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now()""", user, address, public, secret)
    return await _state(request, user, 201)


@router.delete("/api/alerts/devices")
async def forget_device(request: Request, user: str = Depends(signed_in)) -> Response:
    asked = await asked_json(request)
    address = asked.get("endpoint") if isinstance(asked, dict) else None
    if isinstance(address, str) and "\0" not in address:
        await request.app.state.pool.execute("delete from push_devices where user_id = $1 and endpoint = $2", user, address)
    return await _state(request, user)


@router.post("/api/alerts/test")
async def send_test(request: Request, user: str = Depends(signed_in)) -> Response:
    if not push.SENDER:
        return answer(request, {"error": "Alerts are not set up on this server yet."}, 503)
    pool = request.app.state.pool
    language = await pool.fetchval("select language from settings where user_id = $1", user)
    return answer(request, await send_to(pool, user, trial_message(language), push.SENDER))


@scheduler.post("/api/alerts/run")
async def run(request: Request) -> Response:
    """For a scheduler, every few minutes, on hosts where the server falls asleep. Not for a signed-in customer: it needs the header
    "x-alerts-secret: <ALERTS_RUN_SECRET>"."""
    secret, given = settings.ALERTS_RUN_SECRET.encode(), request.headers.get("x-alerts-secret", "").encode()
    if len(secret) < 16 or not hmac.compare_digest(given, secret) or not push.SENDER:
        return answer(request, {"error": "Not found"}, 404)
    return answer(request, await send_due(request.app.state.pool, push.SENDER))
