"""How every answer leaves this server."""
import gzip
import json
from typing import Any

from fastapi import Request
from starlette.responses import Response

from .currency import asked_currency


def answer(request: Request, body: Any, status: int = 200, currency: str | None = None, cache: str = "private, no-store") -> Response:
    """`currency` is what the amounts are in, when that may not be the one asked for: the site shows a note then."""
    data = json.dumps(body, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()
    headers = {"cache-control": cache, "x-display-currency": currency or asked_currency(request), "vary": "accept-encoding"}
    # A few thousand trades shrink to about a tenth.
    if len(data) > 2000 and "gzip" in request.headers.get("accept-encoding", ""):
        data = gzip.compress(data, 5)
        headers["content-encoding"] = "gzip"
    return Response(data, status, headers, "application/json; charset=utf-8")


async def asked_json(request: Request, most: int = 100_000) -> Any:
    """What a form sent, or None. Only real JSON requests: another website can't make a visitor's browser send those."""
    if request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
        return None
    data = b""
    async for piece in request.stream():
        data += piece
        if len(data) > most:
            return None
    try:
        return json.loads(data)
    except ValueError:
        return None
