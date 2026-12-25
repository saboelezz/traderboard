"""Trades the customer types in, changes or deletes. They are saved the way an imported one is ("buy" or "sell", the
amount in coins, the result before fees), so every page counts them by the same rules.

A trade from a file or an exchange is built again on every import, so a change to it would not last: those are refused.
"""
import math
import re
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer, asked_json
from .auth import signed_in, viewer
from .clock import from_ms, now_ms, request_clock, to_ms
from .currency import asked_currency
from .symbols import read_symbol
from .trades import FIELDS, STORED, prepared, sent, trade_number

router = APIRouter()
SLACK_MS = 5 * 60_000  # clocks differ a little; anything later is a typing mistake
EARLIEST = to_ms(datetime(2009, 1, 1, tzinfo=timezone.utc))
LEFT_OUT = {"leverage": 1, "closedAt": None, "exitPrice": None, "fees": 0, "pnl": None, "notes": None}


def _number(low: float, high: float = 1e12, above: bool = False):
    return lambda v: isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and (v > low if above else v >= low) and v <= high


def _moment(text: Any) -> int | None:
    """Only with a zone, or nobody knows which hour was meant."""
    if not isinstance(text, str) or not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)", text, re.ASCII):
        return None
    try:
        return to_ms(datetime.fromisoformat(text))
    except ValueError:
        return None


_amount = _number(0, above=True)
CHECKS = {
    "exchange": lambda v: v in ("binance", "bybit", "okx", "bitget", "kucoin", "manual"),
    "market": lambda v: v in ("spot", "futures"),
    "side": lambda v: v in ("long", "short"),
    "symbol": lambda v: isinstance(v, str) and 0 < len(v.strip()) <= 30,
    "openedAt": lambda v: _moment(v) is not None,
    "quantity": _amount, "entryPrice": _amount, "leverage": _number(1, 500),
    "closedAt": lambda v: v is None or _moment(v) is not None,
    "exitPrice": lambda v: v is None or _amount(v),
    "fees": _number(0), "pnl": lambda v: v is None or _number(-1e12)(v),
    "notes": lambda v: v is None or isinstance(v, str) and len(v.strip()) <= 1000 and "\0" not in v,
}


def wrong_fields(body: Any) -> list[str]:
    if not isinstance(body, dict):
        return [""]
    given = {**LEFT_OUT, **body}
    return [k for k, fine in CHECKS.items() if not fine(given.get(k))] + ([""] if body.keys() - CHECKS.keys() else [])


def problems(body: dict[str, Any], now: int) -> list[str]:
    """What is wrong with a trade whose fields are all in order. The site turns these codes into words."""
    t = {**LEFT_OUT, **body}
    opened, closed, symbol = _moment(t["openedAt"]), _moment(t["closedAt"]), t["symbol"].strip()
    return [code for code, wrong in {
        "symbol": not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._\-/ ]*", symbol) or not read_symbol(symbol, t["exchange"]),
        "future": max(opened, closed or 0) > now + SLACK_MS,
        "tooOld": opened < EARLIEST,
        "closeBeforeOpen": closed is not None and closed <= opened,
        "closeMissing": closed is None and t["exitPrice"] is not None,
        "exitMissing": closed is not None and t["exitPrice"] is None,
        "spotShort": t["market"] == "spot" and t["side"] == "short",
        "spotLeverage": t["market"] == "spot" and t["leverage"] != 1,
        "pnlOpen": closed is None and t["pnl"] is not None,
    }.items() if wrong]


def row_of(body: dict[str, Any]) -> dict[str, Any]:
    """What to save, for a trade without problems."""
    t = {**LEFT_OUT, **body}
    symbol, asset = read_symbol(t["symbol"].strip(), t["exchange"])
    closed = _moment(t["closedAt"])
    result = None
    if closed is not None:  # what the customer says counts before what the prices say
        by_price = (1 if t["side"] == "long" else -1) * (t["exitPrice"] - t["entryPrice"]) * t["quantity"]
        result = t["pnl"] if t["pnl"] is not None else math.floor(by_price * 1e8 + 0.5) / 1e8
    return {
        "exchange": t["exchange"], "instrument_type": t["market"], "asset": asset, "symbol": symbol, "direction": "buy" if t["side"] == "long" else "sell",
        "position_size": t["quantity"], "entry_price": t["entryPrice"], "exit_price": t["exitPrice"], "timestamp": from_ms(_moment(t["openedAt"])),
        "closed_at": None if closed is None else from_ms(closed), "fees": t["fees"], "realized_pnl": result, "leverage": t["leverage"],
        "margin_used": t["entryPrice"] * t["quantity"] / t["leverage"] if t["leverage"] > 1 else None, "is_open": closed is None,
        "remarks": (t["notes"] or "").strip() or None, "funding_rate": None, "expiry": None, "strike_price": None, "option_type": None,
    }


def whole_trade(t: Any) -> dict[str, Any]:
    return {**sent(t, *STORED), "addedByHand": t["source_key"] is None}


async def _typed(request: Request) -> tuple[dict[str, Any] | None, Response | None]:
    """The row to save, or the answer that says what is wrong."""
    body = await asked_json(request)
    wrong = wrong_fields(body)
    if wrong:
        return None, answer(request, {"error": "Some fields are missing or not valid.", "fields": wrong}, 400)
    found = problems(body, now_ms())
    return (None, answer(request, {"error": "The trade does not add up.", "problems": found}, 400)) if found else (row_of(body), None)


async def _may_change(request: Request, number: str, user: str) -> tuple[int, Response | None]:
    trade_id = trade_number(number)
    if not trade_id:
        return 0, answer(request, {"error": "Not a trade number."}, 400)
    trade = await request.app.state.pool.fetchrow("select source_key from trades where id = $1 and user_id = $2", trade_id, user)
    if not trade:
        return 0, _not_found(request)
    if trade["source_key"] is not None:
        return 0, answer(request, {"error": "This trade came from an imported file. Import a corrected file instead."}, 409)
    return trade_id, None


def _not_found(request: Request) -> Response:
    return answer(request, {"error": "Trade not found"}, 404)


@router.post("/api/trades")
async def add_trade(request: Request, user: str = Depends(signed_in)) -> Response:
    row, refused = await _typed(request)
    if refused:
        return refused
    row = {"user_id": user, **row}
    saved = await request.app.state.pool.fetchrow(f"""insert into trades ({", ".join(row)}) values ({", ".join(f"${i + 1}" for i in range(len(row)))})
        returning {FIELDS}""", *row.values())
    return answer(request, whole_trade(saved), 201)


@router.put("/api/trades/{number}")
async def change_trade(request: Request, number: str, user: str = Depends(signed_in)) -> Response:
    row, refused = await _typed(request)
    if refused:
        return refused
    trade_id, refused = await _may_change(request, number, user)
    if refused:
        return refused
    saved = await request.app.state.pool.fetchrow(f"""update trades set {", ".join(f"{k} = ${i + 3}" for i, k in enumerate(row))}
        where id = $1 and user_id = $2 and source_key is null returning {FIELDS}""", trade_id, user, *row.values())
    return answer(request, whole_trade(saved)) if saved else _not_found(request)


@router.get("/api/trades/{number}")
async def one_trade(request: Request, number: str, user: str = Depends(viewer)) -> Response:
    """As stored. The edit form asks for dollars ("x-dollars: 1"), so it never saves converted amounts."""
    trade_id = trade_number(number)
    if not trade_id:
        return answer(request, {"error": "Not a trade number."}, 400)
    rows = await request.app.state.pool.fetch(f"select {FIELDS} from trades where id = $1 and user_id = $2", trade_id, user)
    trades, currency = await prepared(rows, request_clock(request), asked_currency(request))
    return answer(request, whole_trade(trades[0]), currency=currency) if trades else _not_found(request)


@router.delete("/api/trades/{number}")
async def delete_trade(request: Request, number: str, user: str = Depends(signed_in)) -> Response:
    trade_id, refused = await _may_change(request, number, user)
    if refused:
        return refused
    gone = await request.app.state.pool.fetchval("delete from trades where id = $1 and user_id = $2 and source_key is null returning id", trade_id, user)
    return Response(status_code=204, headers={"cache-control": "private, no-store", "x-display-currency": "USD"}) if gone else _not_found(request)
