"""The Money In & Out page: every payment, P2P deal, deposit and withdrawal, in the display currency at the price of its day."""
from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .clock import iso, request_clock, request_range, to_ms, utc_day
from .currency import NoRates, asked_currency, daily_rates

router = APIRouter()
MOST = 10_000  # the newest ones; more would make the page slow


@router.get("/api/payments")
async def payments(request: Request, user: str = Depends(viewer)) -> Response:
    dates = request_range(request, request_clock(request))
    if dates is None:
        return answer(request, {"error": "Dates must be YYYY-MM-DD"}, 400)
    pool, currency = request.app.state.pool, asked_currency(request)
    known = await pool.fetchval("select exists(select from account_flows where user_id = $1 and wallet = 'account')", user)
    rows = [{**r, "ms": to_ms(r["at"])} for r in await pool.fetch("""select id, at, exchange, via, coin, amount, usd, info from account_flows
        where user_id = $1 and wallet = 'account' and ($2::timestamptz is null or at >= $2) and ($3::timestamptz is null or at < $3)
        order by at desc, id desc limit $4""", user, *dates, MOST)]
    try:
        rates = await daily_rates(currency, utc_day(rows[-1]["ms"]), utc_day(rows[0]["ms"])) if rows else {}
    except NoRates:
        return answer(request, {"error": "Rates for this currency can't be read right now"}, 503)
    return answer(request, {"known": known, "currency": currency, "most": MOST if len(rows) == MOST else None, "rows": [{
        "id": r["id"], "at": iso(r["ms"]), "exchange": r["exchange"], "via": r["via"], "coin": r["coin"], "amount": r["amount"],
        "value": None if r["usd"] is None else r["usd"] * rates[utc_day(r["ms"])], "info": r["info"] or {}} for r in rows]})
