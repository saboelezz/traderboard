"""Rounding as the site does it: halves go up. (Python on its own rounds halves to the even number.)"""
import math
from decimal import ROUND_HALF_UP, Decimal


def whole(n: float) -> int:
    return math.floor(n + 0.5)


def cents(n: float) -> float:
    return math.floor(n * 100 + 0.5) / 100


def fixed(n: float, places: int) -> str:
    """With exactly this many decimals: "3.0"."""
    return str(Decimal(n).quantize(Decimal(1).scaleb(-places), ROUND_HALF_UP))
