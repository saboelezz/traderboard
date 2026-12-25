"""The getting-started guide. Progress is read from the customer's own data, so it is right on every device; only
"first review opened" (settings.report_seen_at) and "guide hidden" are stored."""
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer, asked_json
from .auth import viewer
from .clock import request_clock, to_ms
from .evidence import MIN_DISTINCT_DAYS as NEEDED_DAYS, MIN_TRADES as NEEDED_EACH

router = APIRouter()


def progress(finished: list[dict[str, Any]]) -> dict[str, Any]:
    """How close an account is to the behaviour report's first comparison. It needs to know how long trades were held, so those without a
    close time don't count, nor those that broke even."""
    counted = [t for t in finished if t["closed_ms"] is not None and t["closed_ms"] > t["opened_ms"] and t["net"] != 0]
    wins, days = sum(t["net"] > 0 for t in counted), len({t["day"] for t in counted})
    losses = len(counted) - wins
    return {"wins": wins, "losses": losses, "days": days, "neededEach": NEEDED_EACH, "neededDays": NEEDED_DAYS,
            "ready": min(wins, losses) >= NEEDED_EACH and days >= NEEDED_DAYS}


async def _guide(request: Request, user: str) -> dict[str, Any]:
    pool, day = request.app.state.pool, request_clock(request).day
    trades = await pool.fetchrow("select count(*) as count, max(timestamp) as latest from trades where user_id = $1", user)
    finished = [{"opened_ms": (opened := to_ms(r["timestamp"])), "day": day(opened), "closed_ms": to_ms(r["closed_at"]) if r["closed_at"] else None, "net": r["realized_pnl"] - r["fees"]}
                for r in await pool.fetch("select timestamp, closed_at, realized_pnl, fees from trades where user_id = $1 and not is_open and realized_pnl is not null", user)]
    finished_days = sorted({t["day"] for t in finished})
    # A note that was saved empty does not count.
    noted = await pool.fetchval("""select exists (select from day_notes where user_id = $1 and (notes <> '' or market_context <> ''
        or emotional_state is not null or sleep_quality is not null or plan_followed is not null))""", user)
    saved = await pool.fetchrow("select report_seen_at, guide_hidden_at from settings where user_id = $1", user)
    return {
        "trades": trades["count"],
        "report": progress(finished),
        "withoutCloseTime": sum(t["closed_ms"] is None for t in finished),
        "lastDay": day(to_ms(trades["latest"])) if trades["latest"] else None,
        # Between which days the finished trades lie: a page with none in its own dates offers to go there.
        "firstFinished": finished_days[0] if finished_days else None, "lastFinished": finished_days[-1] if finished_days else None,
        "hasNote": noted, "reviewSeen": bool(saved and saved["report_seen_at"]), "hidden": bool(saved and saved["guide_hidden_at"]),
    }


@router.get("/api/guide")
async def guide(request: Request, user: str = Depends(viewer)) -> Response:
    return answer(request, await _guide(request, user))


@router.post("/api/guide")
async def change_guide(request: Request, user: str = Depends(viewer)) -> Response:
    """{ hidden?: true|false, reviewSeen?: true }"""
    asked = await asked_json(request)
    if not isinstance(asked, dict) or not asked or asked.keys() - {"hidden", "reviewSeen"} or not isinstance(asked.get("hidden", True), bool) or asked.get("reviewSeen", True) is not True:
        return answer(request, {"error": "invalid_request"}, 400)
    await request.app.state.pool.execute("""
        insert into settings (user_id, guide_hidden_at, report_seen_at) values ($1, case when $2::bool then now() end, case when $3::bool then now() end)
        on conflict (user_id) do update set updated_at = now(),
          guide_hidden_at = case when $2::bool is null then settings.guide_hidden_at else excluded.guide_hidden_at end,
          report_seen_at = coalesce(excluded.report_seen_at, settings.report_seen_at)""", user, asked.get("hidden"), asked.get("reviewSeen"))
    return answer(request, await _guide(request, user))
