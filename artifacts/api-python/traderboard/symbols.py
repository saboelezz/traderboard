"""How exchanges and people write the name of what was traded."""
import re

DOLLARS = ("FDUSD", "USDT", "USDC", "BUSD", "TUSD", "USDE", "USDS", "DAI", "USD")
OTHER_QUOTES = ("EUR", "GBP", "TRY", "BRL", "JPY", "AUD", "RUB", "UAH", "PLN", "RON", "ARS", "ZAR", "MXN", "SAR", "AED", "BTC", "ETH", "BNB", "SOL", "TRX")


def read_symbol(raw: str, exchange: str) -> tuple[str, str] | None:
    """The symbol as we keep it, and the coin: "btc/usdt" and "BTC-USDT-SWAP" are BTCUSDT of BTC."""
    text = re.sub(r"\s*PERPETUAL$", "-PERP", raw.upper().strip())
    # OKX's futures settled in dollars: BTC-USD_UM-261225, and BTC-USD_UM_XPERP-310912, which goes on like a perpetual.
    text = re.sub(r"-USD_UM_XPERP-\d+$", "-USD-PERP", text).replace("-USD_UM-", "-USD-", 1)
    parts = [p for p in re.split(r"[-/_\s]+", text) if p]
    if not parts:
        return None
    core = [p for i, p in enumerate(parts) if i == 0 or p not in ("SWAP", "PERP")]
    dated = len(core) > 1 and bool(re.fullmatch(r"\d{6,8}", core[-1]))
    if dated:
        core.pop()
    coin = core[0]
    if len(core) == 1:
        # Outside the exchanges "GBPEUR" may be anything, so only dollars are taken off there.
        quotes = DOLLARS if exchange == "manual" else DOLLARS + OTHER_QUOTES
        quote = next((q for q in quotes if len(coin) > len(q) and coin.endswith(q)), "")
        coin = coin.removesuffix(quote)
    symbol = "-".join(parts) if dated else "".join(core) if len(core) > 1 else re.sub("[-_](SWAP|PERP)$", "", text)
    return symbol, coin
