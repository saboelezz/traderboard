"""The Reports page works out its reports in the browser, from GET /api/board/trades. Kept here are the reports a
customer saved: a name, and what the page showed, as the page itself wrote it (src/lib/report.ts)."""
import json
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer, asked_json
from .auth import signed_in, viewer

router = APIRouter()
MOST, LONGEST_NAME, LONGEST_VIEW = 30, 60, 4_000


def asked_reports(body: Any) -> list[dict[str, str]] | None:
    """The whole list as it should be from now on, or None when something in it makes no sense."""
    asked = body.get("reports") if isinstance(body, dict) else None
    if not isinstance(asked, list) or len(asked) > MOST:
        return None
    kept: dict[str, dict[str, str]] = {}
    for r in asked:
        name, view = (r.get("name"), r.get("view")) if isinstance(r, dict) else (None, None)
        if not isinstance(name, str) or not isinstance(view, str) or not 0 < len(name.strip()) <= LONGEST_NAME or len(view) > LONGEST_VIEW:
            return None
        try:
            fine = isinstance(json.loads(view), dict)
        except (ValueError, RecursionError):
            fine = False
        if not fine or "\x00" in name or "\\u0000" in view or "\x00" in view:
            return None
        kept[name.strip()] = {"name": name.strip(), "view": view}  # a name is used once: the last one wins
    return list(kept.values())


@router.get("/api/reports/saved")
async def saved_reports(request: Request, user: str = Depends(viewer)) -> Response:
    return answer(request, {"reports": await request.app.state.pool.fetchval("select saved_reports from settings where user_id = $1", user) or []})


@router.put("/api/reports/saved")
async def save_reports(request: Request, user: str = Depends(signed_in)) -> Response:
    reports = asked_reports(await asked_json(request, 200_000))
    if reports is None:
        return answer(request, {"error": "These reports can't be saved."}, 400)
    await request.app.state.pool.execute("""insert into settings (user_id, saved_reports) values ($1, $2)
        on conflict (user_id) do update set saved_reports = excluded.saved_reports, updated_at = now()""", user, reports)
    return answer(request, {"reports": reports})
