"""Does a trader's behaviour change with losses, or could it be chance? Method and citations: docs/BEHAVIOR_METHOD.md

Each trader is compared with their own history, never with a fixed rule. Every measure is Cliff's delta: the chance
that a value from the "after/with a loss" group is higher than one from the "win" group, minus the reverse.
0 = no difference, +1 = always higher with losses, -1 = always lower. Win rate and profit never affect the score:
they are outcomes, not behaviour.

How sure a result is comes from drawing the trader's days again, 2,000 times. Trades on the same day influence each
other, so whole days are drawn, not single trades.
"""
from bisect import bisect_right
from dataclasses import dataclass
from statistics import fmean, median
from typing import Any, Callable, Iterator

import numpy as np

from .clock import DAY_MS
from .habits import CHASE_RISE, LOTTERY_JUMP
from .rounding import whole
from .trades import Trade

DRAWS = 2000
# Four behaviours are tested at once, so each range is widened (Bonferroni) to keep the overall false-alarm rate near 5%.
TAIL = 0.05 / 4 / 2
# Whether a habit's buys end worse is two comparisons.
BUY_TAIL = 0.05 / 2 / 2
MIN_TRADES = 20
MIN_DAYS_EACH = 10
MIN_DISTINCT_DAYS = 10
MIN_BUYS = 10  # fewer checked buys than this on either side, and the comparison waits
SMALL_DELTA = 0.2  # if even the top of the range is below this, any bias is small
SIZE_WINDOW, SIZE_MIN = 20, 5
CELLS = 4_000_000  # how much is worked on at once, to keep memory low for very active traders

Range = list[float]


def random_numbers(seed: int, start: int, count: int) -> np.ndarray:
    """From 0 up to 1 (the generator is called mulberry32). A fixed start, so the same trades always give the same report."""
    a = (np.arange(start + 1, start + count + 1, dtype=np.uint64) * 0x6D2B79F5 + seed).astype(np.uint32)
    t = (a ^ (a >> 15)) * (a | 1)
    t ^= t + (t ^ (t >> 7)) * (t | 61)
    return (t ^ (t >> 14)) / 2**32


def drawn_days(seed: int, days: int, widest: int) -> Iterator[np.ndarray]:
    """How often each day was drawn: one row for each of DRAWS times that as many days as the trader has are drawn again."""
    rows = max(1, min(DRAWS, CELLS // max(widest, days, 1)))
    for first in range(0, DRAWS, rows):
        n = min(rows, DRAWS - first)
        picked = (random_numbers(seed, first * days, n * days) * days).astype(np.int64)
        yield np.bincount(np.repeat(np.arange(n), days) * days + picked, minlength=n * days).reshape(n, days)


class Group:
    """Values that go with a loss and values that go with a win, each with the day it belongs to."""

    def __init__(self, items: list[tuple[float, bool, int]]) -> None:
        loss, win = (sorted((v, day) for v, lost, day in items if lost is side) for side in (True, False))
        self.loss, self.win, self.days = len(loss), len(win), len({day for _, _, day in items})
        self.loss_day, self.win_day = (np.array([day for _, day in part], dtype=np.int64) for part in (loss, win))
        values, wins = (np.array([v for v, _ in part], dtype=float) for part in (loss, win))
        # For every loss value: how many wins are lower, and how many are not higher.
        self.lower, self.not_higher = np.searchsorted(wins, values, "left"), np.searchsorted(wins, values, "right")

    def delta(self, drawn: np.ndarray) -> np.ndarray:
        """Cliff's delta for each row of drawn days; not a number where only wins or only losses were drawn."""
        losses = drawn[:, self.loss_day]
        wins = np.zeros((len(drawn), self.win + 1), dtype=np.int64)
        np.cumsum(drawn[:, self.win_day], axis=1, out=wins[:, 1:])
        pairs = losses.sum(axis=1) * wins[:, -1]
        higher = np.einsum("ij,ij->i", losses, wins[:, self.lower]) + np.einsum("ij,ij->i", losses, wins[:, self.not_higher])
        return np.divide(higher - pairs, pairs, out=np.full(len(drawn), np.nan), where=pairs > 0)


def likely_range(samples: np.ndarray, tail: float = TAIL) -> Range:
    s = np.sort(samples[~np.isnan(samples)])
    return [float(s[whole(q * (len(s) - 1))]) for q in (tail, 1 - tail)]


def points(delta: Any) -> Any:
    return 100 * (1 - np.maximum(0, delta))


@dataclass
class Measure:
    id: str
    domain: str | None
    needed: int
    group: Group

    def usable(self) -> bool:
        return min(self.group.loss, self.group.win) >= self.needed and self.group.days >= MIN_DISTINCT_DAYS


def measured(trades: list[Trade], timed: list[Trade], day_of: Callable[[Trade], int], shift: int) -> list[Measure]:
    # 1. Are losers held longer than winners?
    holding = [(t["closed_ms"] - t["opened_ms"], t["net"] < 0, day_of(t)) for t in timed if t["net"]]

    # 2 and 3. What happens in the 24 hours after a result is known? Size is relative to the trader's recent typical
    # size, so account growth is not read as bias.
    sizing, reentry = [], []
    by_close = sorted(timed, key=lambda t: t["closed_ms"])
    closes = [t["closed_ms"] for t in by_close]
    last: Trade | None = None
    for i, t in enumerate(trades):
        closed = bisect_right(closes, t["opened_ms"])
        before = by_close[closed - 1] if closed else None
        gap = t["opened_ms"] - before["closed_ms"] if before else 0
        if before is None or not before["net"] or gap > DAY_MS:
            continue
        recent = [x["notional"] for x in trades[max(0, i - SIZE_WINDOW):i]]
        if len(recent) >= SIZE_MIN and (usual := median(recent)) > 0:
            sizing.append((t["notional"] / usual, before["net"] < 0, day_of(t)))
        # Only the first entry after each close is a re-entry. Negated so that higher = faster.
        if before is not last:
            reentry.append((-gap, before["net"] < 0, day_of(t)))
        last = before

    # 4. Trade size in the later half of the day, after an early loss or gain. Average size, not total: a long-held early
    # loser pushes the day's other trades later, which would raise the total without any change in behaviour.
    later = []
    if timed:
        split = median((t["opened_ms"] + shift) % DAY_MS for t in trades)
        early: dict[int, float] = {}
        late: dict[int, list[float]] = {}
        for t in trades:
            opened = t["opened_ms"] + shift
            split_at = opened // DAY_MS * DAY_MS + split
            if opened > split_at:
                late.setdefault(day_of(t), []).append(t["notional"])
            elif t["closed_ms"] is not None and t["closed_ms"] + shift <= split_at:
                early[day_of(t)] = early.get(day_of(t), 0) + t["net"]
        later = [(fmean(sizes), early[day] < 0, day) for day, sizes in late.items() if early.get(day)]

    # In this order: each domain is scored by its first usable measure. Averaging both risk measures would let a vague
    # one hide a clear one. No study found tests reentry_speed directly, so it is shown but never scored.
    return [Measure("loss_holding", "letting_go", MIN_TRADES, Group(holding)), Measure("size_after_loss", "risk_after_loss", MIN_TRADES, Group(sizing)),
            Measure("size_later_in_day", "risk_after_loss", MIN_DAYS_EACH, Group(later)), Measure("reentry_speed", None, MIN_TRADES, Group(reentry))]


def buy_habit(name: str, flag_of: Callable[[Trade], bool | None], trades: list[Trade], day_of: Callable[[Trade], int], days: int, extra: int) -> dict[str, Any]:
    """Do the trader's buys after a jump (or of lottery-like coins) end worse than their other checked buys? Unlike the
    measures this compares results, because the research claim is about results: such buys do worse afterwards (Barber
    & Odean 2008; Bali, Cakici & Whitelaw 2011). It is shown, never scored."""
    checked = [(t, flag) for t in trades if (flag := flag_of(t)) is not None]
    mine, rest = ([t["net"] for t, flag in checked if flag is side] for side in (True, False))
    average, other = (sum(nets) / len(nets) if nets else None for nets in (mine, rest))
    found = {"id": name, "trades": len(mine), "others": len(rest), "neededEach": MIN_BUYS, "net": sum(mine), "avgNet": average, "otherAvgNet": other,
             "status": "insufficient_data" if checked else "not_checked", "diff": None, "range": None}
    if min(len(mine), len(rest)) < MIN_BUYS:
        return found
    per_day = np.zeros((days, 4))
    for t, flag in checked:
        per_day[day_of(t), 0 if flag else 2] += t["net"]
        per_day[day_of(t), 1 if flag else 3] += 1
    sums = np.concatenate([drawn @ per_day for drawn in drawn_days(len(checked) * 104729 + extra, days, days)])
    sums = sums[(sums[:, 1] > 0) & (sums[:, 3] > 0)]
    low, high = likely_range(sums[:, 0] / sums[:, 1] - sums[:, 2] / sums[:, 3], BUY_TAIL)
    return {**found, "diff": average - other, "range": [low, high], "status": "costs_you" if high < 0 else "better" if low > 0 else "inconclusive"}


def profile_of(scored: list[dict[str, Any]]) -> str:
    seen = {(m["domain"], m["status"]) for m in scored}
    statuses = {status for _, status in seen}
    holds, raises = ("letting_go", "detected") in seen, ("risk_after_loss", "detected") in seen
    if holds or raises:
        return "both" if holds and raises else "holds_losers" if holds else "raises_risk_after_losses"
    if statuses == {"insufficient_data"}:
        return "not_enough_data"
    if ("risk_after_loss", "opposite") in seen:
        return "more_risk_after_wins"
    return "no_strong_bias" if statuses <= {"minimal", "opposite"} else "not_enough_evidence"


def analyse(finished: list[Trade], offset_minutes: int = 0) -> dict[str, Any]:
    """The report on finished trades. `offset_minutes`: how far the customer's clock is ahead of UTC."""
    shift = offset_minutes * 60_000
    trades = sorted(finished, key=lambda t: t["opened_ms"])
    numbers: dict[int, int] = {}
    for t in trades:
        numbers.setdefault((t["opened_ms"] + shift) // DAY_MS, len(numbers))
    days = len(numbers)

    def day_of(t: Trade) -> int:
        return numbers[(t["opened_ms"] + shift) // DAY_MS]

    timed = [t for t in trades if t["closed_ms"] is not None and t["closed_ms"] > t["opened_ms"]]
    measures = measured(trades, timed, day_of, shift)
    usable = [m for m in measures if m.usable()]
    counted = [next((m.id for m in usable if m.domain == domain), None) for domain in ("letting_go", "risk_after_loss")]
    once = np.ones((1, max(days, 1)), dtype=np.int64)
    point = {m.id: float(m.group.delta(once)[0]) for m in usable}

    day_sums = np.zeros((days, 2))
    for t in trades:
        day_sums[day_of(t)] += (t["net"], 1)
    draws: dict[str, list[np.ndarray]] = {m.id: [] for m in usable}
    means = []
    if days:
        for drawn in drawn_days(len(trades) * 7919 + 17, days, max((m.group.loss + m.group.win for m in usable), default=0)):
            for m in usable:
                draws[m.id].append(m.group.delta(drawn))
            sums = drawn @ day_sums
            means.append(sums[:, 0] / sums[:, 1])
    samples = {name: np.concatenate(parts) for name, parts in draws.items()}

    shown = []
    for m in measures:
        line = {"id": m.id, "domain": m.domain, "status": "insufficient_data", "delta": None, "range": None, "points": None,
                "sample": {"loss": m.group.loss, "win": m.group.win, "neededEach": m.needed}}
        if m.id in point:
            low, high = likely_range(samples[m.id])
            line |= {"status": "detected" if low > 0 else "opposite" if high < 0 else "minimal" if high < SMALL_DELTA else "inconclusive", "delta": point[m.id],
                     "range": [low, high], "points": whole(float(points(point[m.id]))) if m.id in counted else None}
        shown.append(line)

    score = None
    if None not in counted:
        first, second = counted
        score = {"points": whole(float(points(point[first]) + points(point[second])) / 2),
                 "range": [whole(x) for x in likely_range((points(samples[first]) + points(samples[second])) / 2)]}
    gross, fees = sum(t["realized_pnl"] for t in trades), sum(t["fees"] for t in trades)
    mean_range = likely_range(np.concatenate(means)) if len(trades) >= MIN_TRADES and days >= MIN_DISTINCT_DAYS else None
    return {
        "score": score, "profile": profile_of([m for m in shown if m["domain"]]), "measures": shown,
        "result": {
            "closedTrades": len(trades), "gross": gross, "fees": fees, "net": gross - fees, "feesErasedProfit": gross > 0 >= gross - fees,
            "meanNetPerTrade": (gross - fees) / len(trades) if trades else None, "meanRange": mean_range,
            "verdict": "insufficient_data" if not mean_range else "profit_beyond_luck" if mean_range[0] > 0 else "loss_beyond_luck" if mean_range[1] < 0
            else "not_distinguishable_from_luck",
        },
        "tradesWithoutCloseTime": len(trades) - len(timed),
        "buyHabits": [buy_habit(name, at_least(field, least), trades, day_of, days, extra)
                      for name, field, least, extra in (("chasing", "rise_24h", CHASE_RISE, 1), ("lottery", "biggest_day", LOTTERY_JUMP, 2))],
    }


def at_least(field: str, least: float) -> Callable[[Trade], bool | None]:
    """Whether a coin had risen that much before the buy; None when its prices aren't known (coin_moves.py)."""
    return lambda t: None if t.get(field) is None else t[field] >= least
