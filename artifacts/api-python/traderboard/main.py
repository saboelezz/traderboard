"""The program: `python -m traderboard`."""
import asyncio
import logging
import math
import time
from contextlib import asynccontextmanager
from typing import AsyncIterator

import uvicorn
from fastapi import Depends, FastAPI, Request
from starlette.responses import Response

from . import (accuracy, alerts, balance, behavior, board, calendar_year, cash_flow, check_in, coverage, days, expenses, guide, market, notifications, payments, plan, positions, preferences, push, reports, review,
               risk, rule_test, settings, statement, strategy, trade_chart, trade_list, trade_story, trends, typed_trades)
from .alert_sender import every_minute
from .answers import answer
from .auth import EXAMPLE_USERS, Refused, viewer, visitor_address
from .db import open_pool
from .old_server import OldServer
from .web import close_web

log = logging.getLogger("traderboard")


@asynccontextmanager
async def running(app: FastAPI) -> AsyncIterator[None]:
    app.state.old = OldServer()
    try:
        # The older server creates and updates the tables, so it goes first.
        await app.state.old.start()
        app.state.pool = await open_pool()
        if push.SENDER:
            timer = asyncio.create_task(every_minute(app.state.pool, push.SENDER))
        else:
            log.info("Phone alerts are off: set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT to turn them on (LAUNCH.md)")
        yield
        if push.SENDER:
            timer.cancel()
        await app.state.pool.close()
    finally:
        await close_web()
        await app.state.old.stop()


class Limit:
    """Far above what a person clicking through the site needs."""

    def __init__(self, most: int, seconds: int) -> None:
        self.most, self.seconds = most, seconds
        self.seen: dict[str, tuple[int, float]] = {}

    def wait(self, who: str) -> int:
        now = time.monotonic()
        if len(self.seen) > 10_000:
            self.seen = {k: v for k, v in self.seen.items() if v[1] > now}
        count, until = self.seen.get(who, (0, 0.0))
        if until <= now:
            count, until = 0, now + self.seconds
        self.seen[who] = (count + 1, until)
        return math.ceil(until - now) if count + 1 > self.most else 0


class TooMany(Exception):
    pass


limit = Limit(600, 60)


async def not_too_many(request: Request, user: str = Depends(viewer)) -> None:
    # Everyone shares the example account, so there it counts per address.
    wait = limit.wait(visitor_address(request) if user in EXAMPLE_USERS else user)
    if wait:
        raise TooMany(wait)


app = FastAPI(lifespan=running, docs_url=None, redoc_url=None, openapi_url=None)
for page in (board, statement, calendar_year, days, balance, cash_flow, expenses, strategy, coverage, accuracy, guide, trade_list, typed_trades, trade_story, trade_chart,
             behavior, review, risk, market, trends, reports, positions, payments, preferences, rule_test, plan, check_in, alerts, notifications):
    app.include_router(page.router, dependencies=[Depends(not_too_many)])
app.include_router(alerts.scheduler)


@app.exception_handler(Refused)
async def refused(request: Request, err: Refused) -> Response:
    return answer(request, {"error": err.error}, err.status)


@app.exception_handler(TooMany)
async def too_many(request: Request, err: TooMany) -> Response:
    reply = answer(request, {"error": "Too many requests. Please try again shortly.", "code": "too_many"}, 429)
    reply.headers["retry-after"] = str(err.args[0])
    return reply


@app.exception_handler(Exception)
async def went_wrong(request: Request, _: Exception) -> Response:
    # The details are in the log; the customer gets a short answer.
    return answer(request, {"error": "Something went wrong. Please try again."}, 500)


# Everything that has not moved to Python yet: the rest of the API and the website's own files.
@app.api_route("/{path:path}", methods=["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"])
async def everything_else(request: Request) -> Response:
    return await request.app.state.old.send(request)


@app.middleware("http")
async def safe_headers(request: Request, call_next) -> Response:
    """Rules the browser follows. Answers of the older server carry their own."""
    reply = await call_next(request)
    for name, value in {
        "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN", "content-security-policy": "frame-ancestors 'self'",
        "referrer-policy": "strict-origin-when-cross-origin", "permissions-policy": "camera=(), microphone=(), geolocation=()",
    }.items():
        reply.headers.setdefault(name, value)
    if request.headers.get("x-forwarded-proto") == "https":
        reply.headers.setdefault("strict-transport-security", "max-age=31536000")
    return reply


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    if not settings.DATABASE_URL:
        raise SystemExit("DATABASE_URL is missing (LAUNCH.md)")
    # Hosts keep connections open for a while; closing them first would show customers a "bad gateway" page.
    uvicorn.run(app, host=settings.HOST, port=settings.PORT, access_log=False, server_header=False, date_header=False,
                proxy_headers=False, timeout_keep_alive=120, timeout_graceful_shutdown=20)
