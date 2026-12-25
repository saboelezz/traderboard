"""One connection pool for everything this server reads from other websites. Making one takes a quarter of a second."""
import httpx

_client: httpx.AsyncClient | None = None


def web() -> httpx.AsyncClient:
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(timeout=8, headers={"user-agent": "Mozilla/5.0 (compatible; MarketReader/1.0)"})
    return _client


async def close_web() -> None:
    if _client:
        await _client.aclose()
