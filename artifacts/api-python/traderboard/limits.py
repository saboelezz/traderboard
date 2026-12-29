"""Stops one person or one script from using up the server for everyone else. Counts are kept in memory."""
import math
import time


class Limit:
    def __init__(self, most: int, seconds: int) -> None:
        self.most, self.seconds = most, seconds
        self.seen: dict[str, tuple[int, float]] = {}

    def wait(self, who: str) -> int:
        """0 when allowed, otherwise the seconds to wait."""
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
