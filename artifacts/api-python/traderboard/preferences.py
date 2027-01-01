"""The Settings page: what the customer chose. (settings.py is what the server itself is set up with.)"""
import math
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer, asked_json
from .auth import signed_in, viewer
from .currency import CODES

router = APIRouter()
# Column: its name on the site, and what a new customer starts with.
FIELDS = {"language": ("language", "en"), "theme": ("theme", "dark"), "currency": ("currency", "USD"), "alert_unrealized_pnl_threshold": ("alertUnrealizedPnlThreshold", None),
          "alert_funding_cost_threshold": ("alertFundingCostThreshold", None), "privacy_mode": ("privacyMode", False),
          "view": ("view", None)}
CHOICES = {"language": ("en", "ar", "tr", "es", "zh", "ru", "ko", "fr", "pt"), "theme": ("light", "dark", "high-contrast"), "currency": CODES, "view": ("lite", "advanced")}
MOST = 1e12


def asked_preferences(body: Any) -> dict[str, Any] | None:
    """The columns to change. What was not sent stays as it is. None when something makes no sense."""
    if not isinstance(body, dict):
        return None
    change = {column: body[name] for column, (name, _) in FIELDS.items() if name in body}
    for column, v in change.items():
        if column == "privacy_mode":
            fine = isinstance(v, bool)
        elif column in CHOICES:
            fine = v in CHOICES[column]
        else:
            fine = v is None or (type(v) in (int, float) and math.isfinite(v) and abs(v) <= MOST)
        if not fine:
            return None
    return change


def shown(row: Any) -> dict[str, Any]:
    return {name: row[column] if row else start for column, (name, start) in FIELDS.items()}


@router.get("/api/settings")
async def preferences(request: Request, user: str = Depends(viewer)) -> Response:
    return answer(request, shown(await request.app.state.pool.fetchrow("select * from settings where user_id = $1", user)))


@router.put("/api/settings")
async def save_preferences(request: Request, user: str = Depends(signed_in)) -> Response:
    change = asked_preferences(await asked_json(request))
    if change is None:
        return answer(request, {"error": "These settings can't be saved."}, 400)
    columns = ", ".join(("user_id", *change))
    values = ", ".join(f"${i + 1}" for i in range(len(change) + 1))
    row = await request.app.state.pool.fetchrow(f"""insert into settings ({columns}) values ({values})
        on conflict (user_id) do update set updated_at = now(){"".join(f", {c} = excluded.{c}" for c in change)} returning *""", user, *change.values())
    return answer(request, shown(row))
