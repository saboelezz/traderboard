"""Passes requests on to the older server, byte for byte, until everything has moved to Python."""
import asyncio
import logging
import os
import shlex
import signal
import time

import httpx
from fastapi import Request
from starlette.background import BackgroundTask
from starlette.responses import JSONResponse, Response, StreamingResponse

from . import settings

log = logging.getLogger("traderboard")
# Belong to one connection, not to the message.
HOP = {b"connection", b"keep-alive", b"proxy-authenticate", b"proxy-authorization", b"te", b"trailer", b"transfer-encoding", b"upgrade"}


class OldServer:
    def __init__(self) -> None:
        # Reading a trade file or a whole exchange account can take minutes.
        self.client = httpx.AsyncClient(base_url=settings.OLD_SERVER, timeout=httpx.Timeout(300, connect=5), follow_redirects=False,
                                        limits=httpx.Limits(max_connections=200, max_keepalive_connections=50, keepalive_expiry=60))
        self.process: asyncio.subprocess.Process | None = None
        self.watch: asyncio.Task[None] | None = None
        self.example_turn, self.example_until = asyncio.Lock(), dict[str, float]()

    async def start(self) -> None:
        if not settings.OLD_SERVER_CMD:
            return
        port = httpx.URL(settings.OLD_SERVER).port or 3001
        self.process = await asyncio.create_subprocess_exec(*shlex.split(settings.OLD_SERVER_CMD), env={**os.environ, "PORT": str(port)})
        # It sets up the database before it answers. The host must not send customers here before that.
        # A small free host needs minutes for this.
        for _ in range(1200):
            if self.process.returncode is not None:
                raise RuntimeError(f"The older server stopped at the start ({self.process.returncode})")
            try:
                if (await self.client.get("/api/healthz")).status_code == 200:
                    self.watch = asyncio.create_task(self._stop_together(self.process))
                    return
            except httpx.HTTPError:
                pass
            await asyncio.sleep(0.5)
        raise RuntimeError("The older server did not start within ten minutes")

    async def _stop_together(self, process: asyncio.subprocess.Process) -> None:
        # Half a site helps nobody: the host starts both again.
        code = await process.wait()
        log.error("The older server stopped (%s)", code)
        signal.raise_signal(signal.SIGTERM)

    async def stop(self) -> None:
        if self.watch:
            self.watch.cancel()
        await self.client.aclose()
        if self.process and self.process.returncode is None:
            self.process.terminate()
            try:
                await asyncio.wait_for(self.process.wait(), 20)
            except TimeoutError:
                self.process.kill()

    async def fresh_example(self, which: str) -> None:
        """The older server still writes the example accounts' invented trades, whenever it is asked for them."""
        async with self.example_turn:
            if time.monotonic() < self.example_until.get(which, 0):
                return
            wait = 300
            try:
                (await self.client.get("/api/tba/live", headers={"x-example": which})).raise_for_status()
            except httpx.HTTPError as err:
                log.warning("The example account was not brought up to date: %r", err)
                wait = 30
            self.example_until[which] = time.monotonic() + wait

    async def send(self, request: Request) -> Response:
        url = httpx.URL(settings.OLD_SERVER).copy_with(raw_path=request.scope["raw_path"] + (b"?" + request.scope["query_string"] if request.scope["query_string"] else b""))
        headers = [(k, v) for k, v in request.headers.raw if k.lower() not in HOP]
        has_body = "content-length" in request.headers or "transfer-encoding" in request.headers
        outgoing = self.client.build_request(request.method, url, headers=headers, content=request.stream() if has_body else None)
        try:
            reply = await self.client.send(outgoing, stream=True)
        except httpx.HTTPError as err:
            log.error("The older server did not answer %s: %r", request.url.path, err)
            return JSONResponse({"error": "Something went wrong. Please try again."}, 503)
        answer = StreamingResponse(reply.aiter_raw(), status_code=reply.status_code, background=BackgroundTask(reply.aclose))
        answer.raw_headers = [(k.lower(), v) for k, v in reply.headers.raw if k.lower() not in HOP]
        return answer
