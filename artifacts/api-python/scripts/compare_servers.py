"""Asks the older server and this one the same questions and compares every value. Run it before an address moves,
while the older server still answers it.

python scripts/compare_servers.py . log.txt <preview folder> [part of an address], while the preview is open.
"""
import csv
import json
import os
import pathlib
import subprocess
import sys
import time
from datetime import date, timedelta

import httpx

folder, log, preview = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3])
only = sys.argv[4] if len(sys.argv) > 4 else ""
keys = json.loads((preview / "keys.json").read_text())
PORT = os.environ.get("COMPARE_PORT", "8085")
OLD, NEW = os.environ.get("COMPARE_WITH", "http://127.0.0.1:8081"), f"http://127.0.0.1:{PORT}"
env = {**os.environ, "PORT": PORT, "OLD_SERVER": OLD, "DATABASE_URL": "postgres://postgres:tmp@127.0.0.1:55440/tb", "CLERK_JWT_KEY": keys["publicKey"],
       "CLERK_PUBLISHABLE_KEY": "pk_test_cHJldmlldy5jbGVyay5hY2NvdW50cy5kZXYk", "PYTHONDONTWRITEBYTECODE": "1", "HOST": "127.0.0.1"}
old, new = httpx.Client(base_url=OLD, timeout=60), httpx.Client(base_url=NEW, timeout=60)
bad = asked = 0
today = date.today()
day = lambda back: (today - timedelta(days=back)).isoformat()

PLACES = ("tb_tz=Asia%2FRiyadh", "tb_tz=America%2FNew_York; tb_cur=SAR", "tb_cur=BTC; tb_tz=Asia%2FKolkata")
FILTERS = ("", "&q=btc&side=short&market=futures", "&exchange=Binance")
WHO = {"demo": {"authorization": "Bearer " + keys["token"]}, "real": {"authorization": "Bearer " + keys["testToken"]}, "example": {"x-example": "1"}}
QUESTIONS = [
    *(f"/api/board/trades?tile={t}{f}" for t in ("custom:2019-01-01:2026-12-24", "custom:2022-01-01:2022-12-31", "lastYear", "last30", "nonsense") for f in FILTERS),
    *(f"/api/board?tiles={t}{f}" for t in ("today,yesterday,last7,month,lastMonth", "week,lastWeek,quarter,lastQuarter,year,lastYear", "custom:2021-01-01:2021-12-31,month-12,quarter-4,week-5,last30", "x")
      for f in (*FILTERS, "&compare=year", "&compare=none")),
    "/api/board", "/api/board?tiles=",
    *(f"/api/board/answers?{d}{f}" for d in ("", f"from={day(400)}&to={day(3)}", "from=2021-02-01", "to=2022-01-31", "from=2021-2-1") for f in FILTERS),
    *(f"/api/pnl-breakdown{c}?{q}" for c in ("", "/coins") for q in ("", "by=week&count=12", "by=month&count=all", "by=quarter&count=all", "by=year&count=all", "by=week&count=all",
      f"by=month&from=2021-03-10&to={day(20)}", "from=2022-05-01&to=2022-04-01", "by=day&count=-3", "count=999")),
    "/api/changes", "/api/guide", "/api/coverage", "/api/accuracy",
    *(f"/api/tba/calendar-year{q}" for q in ("", "?year=26", *(f"?year={y}" for y in range(2019, 2028)))),
    *(f"/api/trades{a}?{q}" for a in ("", "/analytics", "/narrative") for q in (
        "", "limit=5000", "limit=20&page=3&sort=net", "instrumentType=coinm", "instrumentType=usdm&result=lost", "instrumentType=spot&held=week", "asset=eth&direction=long", "symbol=btcusdt&direction=short",
        "dateFrom=2021-03-01&dateTo=2021-06-30", "dateFrom=2021-02-31", "leverageMin=2&leverageMax=20", "pnlMin=-50&pnlMax=100.5", "valueMin=1000&valueMax=5000", "tags=FOMO,Breakout,Revenge", "tags=nothing",
        "result=won&held=hour", "result=liquidated", "result=open", "held=day", "held=longer", "plan=yes", "plan=no", "plan=none&notes=without", "notes=with", "mood=focused", "exchange=binance&result=x", "pnlMin=x")),
    *(f"/api/trades?limit=300&sort={s}&dir={d}" for s in ("opened", "closed", "symbol", "side", "value", "net", "fees", "held", "nope") for d in ("asc", "desc")),
    "/api/trades/overview", "/api/trades?limit=6000", "/api/trades?sort=net.x", "/api/trades?page=0", "/api/trades/x", "/api/trades/999999999",
    "/api/tba/first-year", *(f"/api/tba/calendar?month={m}" for m in ("2021-03", "2022-11", "2026-10", "2026-12", "2026-13", "")),
    *(f"/api/tba/{a}?{q}" for a in ("strategy-trades", "asset-moves", "money-moves") for q in ("", f"from={day(30)}&to={day(0)}", "from=2020-01-01", "from=2021-02-01&to=2021-03-31", "to=2021-06-30", "from=2021-2-1")),
    *(f"/api/tba/{a}/{d}" for a in ("day", "journal") for d in ("2021-03-27", "2021-02-22", "2026-12-07", "2026-11-18", day(0), "2019-01-01", "nonsense")),
    *(f"/api/{a}?{q}&tzOffset=180" for a in ("tba/behavior", "tba/behavior/deep", "risk-view") for q in ("", "period=year", "period=all", "period=week", f"from={day(90)}&to={day(0)}", "from=2020-01-01",
      "from=2021-01-01&to=2021-12-31", "from=2022-03-01&to=2022-05-31", "to=2021-06-30&period=all", "from=2021-2-1")),
    *(f"/api/tba/behavior?from=2021-01-01&to=2022-12-31&tzOffset={o}" for o in ("-300", "", "x", "900")),
    *(f"/api/review?{q}" for q in ("", f"from={day(6)}&to={day(0)}", "from=2026-12-01&to=2026-12-31", "from=2026-10-01&to=2026-12-31", "from=2021-03-01&to=2021-03-31", "from=2021-01-01&to=2021-12-31",
      "from=2022-01-01&to=2022-12-31", "from=2022-06-06&to=2022-06-06", "from=2019-01-01&to=2019-02-01", "from=2021-01-01&to=2022-12-31", "from=2022-05-01&to=2022-04-01")),
    *(f"/api/trends-monthly?{q}" for q in ("", "by=week&count=12", "by=month&count=all", "by=quarter&count=all", "by=year&count=all", "by=week&count=all", f"by=month&from=2021-03-10&to={day(20)}",
      "from=2022-05-01&to=2022-04-01", "by=day&count=-3")),
    "/api/positions-view", *(f"/api/payments?{q}" for q in ("", f"from={day(30)}&to={day(0)}", "from=2020-01-01", "from=2021-01-01&to=2021-12-31", "to=2022-06-30", "from=2019-01-01&to=2019-02-01", "from=2021-2-1")),
    *(f"/api/rule-test?{d}{r}" for d in ("", f"from={day(90)}&to={day(0)}&", "from=2021-01-01&to=2022-12-31&", "from=2022-03-01&", "to=2021-06-30&", "from=2021-2-1&") for r in (
        "", "wait=30&maxDay=5&night=1&stopAfter=3&maxSize=2", "wait=1440", "maxDay=1", "night=true", "stopAfter=1", "maxSize=1.5", "maxSize=0.2&wait=-5&maxDay=x&stopAfter=99")),
    "/api/check-in", "/api/alerts", "/api/settings",
    *(f"/api/tba/balance?{q}" for q in ("", f"from={day(30)}&to={day(0)}", f"from={day(1)}&to={day(0)}", "from=2020-01-01&to=2030-01-01", "from=2026-02-01&to=2026-01-01")),
]
# Besides a part of an address: single trades, saving (run it alone, the others would count its trades), and the rest.
PARTS = ("one", "write", "rest")
CENTS = ("avgWin", "avgLoss", "winSum", "lossSum", "grossGains", "grossLosses", "largestWin", "largestLoss", "volume", "net")


# What the older server also sends, though no page shows it.
UNUSED = {"/api/tba/behavior": ("period", "tagStats", "bestPerformingHour", "worstPerformingHour"), "/api/tba/behavior/deep": ("period",)}


def shown(path, x):
    """An older answer without those."""
    address = path.split("?")[0]
    if address not in UNUSED or not isinstance(x, dict):
        return x
    x = {k: v for k, v in x.items() if k not in UNUSED[address]}
    if "metrics" in x:
        x["metrics"] = {k: v for k, v in x["metrics"].items() if k.startswith("avgHolding")}
    if "heatmap" in x:
        x["heatmap"] = [{k: v for k, v in cell.items() if k != "dayName"} for cell in x["heatmap"]]
    return x


def number_or_text(cell):
    try:
        return float(cell)
    except ValueError:
        return cell


def tidy(x):
    """Rows that are equal in what they are sorted by have no order of their own."""
    if isinstance(x, dict):
        if isinstance(x.get("csv"), str):  # 1e-7 and 0.0000001 are the same number
            x = {**x, "csv": sorted(([number_or_text(c) for c in line] for line in csv.reader(x["csv"].splitlines())), key=str)}
        return {k: sorted(v) if k == "habits" and v and isinstance(v[0], str) else tidy(v) for k, v in x.items()}
    if isinstance(x, list):
        x = [tidy(v) for v in x]
        if x and isinstance(x[0], dict):
            if x[0].keys() == {"key", "n"}:
                return sorted(x, key=lambda c: (-c["n"], c["key"]))
            if "weekday" in x[0] and "id" in x[0]:
                return sorted(x, key=lambda t: t["id"])
            if {"day", "hour"} <= x[0].keys():
                return sorted(x, key=lambda c: (c["day"], c["hour"]))
            if "adherence" in x[0]:
                return sorted(x, key=lambda r: r["adherence"])
            if x[0].keys() == {"tag", "count"}:
                return sorted(x, key=lambda c: (-c["count"], c["tag"]))
            if "asset" in x[0] and "id" not in x[0]:
                return sorted(x, key=lambda t: json.dumps(t, sort_keys=True))
            if "time" in x[0]:
                return sorted(x, key=lambda t: (t["time"], t["id"]))
            if "at" in x[0]:
                return sorted(x, key=lambda t: (t["at"], t.get("id", 0)))
            if "readAt" in x[0]:
                return sorted(x, key=lambda a: a["id"])
            if x[0].keys() == {"asset", "symbol", "id"}:
                return sorted(x, key=lambda t: t["asset"])
            if "net" in x[0] and ({"symbol", "key"} & x[0].keys()):
                return sorted(x, key=lambda r: (-round(r["net"], 6), r.get("market", ""), r.get("symbol") or r.get("key")))
    return x


def same(a, b, path=""):
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool) and not isinstance(b, bool):
        # Hours pass between two questions, and cents may round either way at exactly half a cent.
        near = 0.0101 if path.endswith(("hoursOpen", "timesWinHold")) or path.startswith(".stats.total") or path in (".stats.netPnl", ".bestDay", ".worstDay") or (path.startswith((".dailyData[", ".byAsset[")) and path.endswith(".pnl")) or (path.startswith(".days[") and path.split(".")[-1] in CENTS) else 1e-9 * max(1, abs(a), abs(b))
        return [] if abs(a - b) <= near else [(path, a, b)]
    if isinstance(a, dict) and isinstance(b, dict):
        return [x for k in a.keys() | b.keys() for x in same(a.get(k, "MISSING"), b.get(k, "MISSING"), f"{path}.{k}")]
    if isinstance(a, list) and isinstance(b, list):
        return [(path, len(a), len(b))] if len(a) != len(b) else [x for i, (p, q) in enumerate(zip(a, b)) for x in same(p, q, f"{path}[{i}]")]
    return [] if a == b else [(path, a, b)]


def compare(name, path, headers, method="GET", body=None, own=()):
    """`own`: what the two servers may differ in, such as the number of the trade each has just saved. A list of two
    paths asks each server for its own."""
    global bad, asked
    times, replies = [], []
    for server, address in zip((old, new), path if isinstance(path, list) else (path, path)):
        start = time.perf_counter()
        reply = server.request(method, address, headers=headers, **({"json": body} if body is not None else {}))
        while reply.status_code == 429:  # the older server counts all of a person's questions, also from another run of this script
            time.sleep(int(reply.headers.get("retry-after", 5)) + 1)
            start = time.perf_counter()
            reply = server.request(method, address, headers=headers, **({"json": body} if body is not None else {}))
        replies.append(reply)
        times.append(1000 * (time.perf_counter() - start))
    a, b = replies
    said, skip = [r.json() if r.content else None for r in replies], ()
    said[0] = shown(path, said[0]) if isinstance(path, str) else said[0]
    if a.status_code == b.status_code == 400:  # refused by both; the site doesn't show the older server's technical words
        skip = ("error", "fields")
    left = [{k: v for k, v in s.items() if k not in (*own, *skip)} if isinstance(s, dict) else s for s in said]
    found = same(tidy(left[0]), tidy(left[1])) + [(k, a.headers.get(k), b.headers.get(k)) for k in (
        "x-display-currency", "x-frame-options", "content-security-policy", "cache-control") if a.headers.get(k) != b.headers.get(k)]
    if a.status_code != b.status_code:
        found.append(("status", a.status_code, b.status_code))
    asked += 1
    bad += bool(found)
    if found:
        print(f"{name} {method} {path} [{headers.get('cookie', '')}]: {len(found)} DIFFERENT", found[:3])
    return said if own else times


def trades_of(headers, query):
    return [t["id"] for t in old.get(f"/api/trades?{query}", headers=headers).json()["trades"]]


def one_by_one(who, headers):
    """Single trades: the newest, the oldest, forced closes, open ones and some in between."""
    some = {i for q in ("limit=4", "limit=4&dir=asc", "limit=4&result=liquidated", "limit=2&result=open", "limit=3&sort=net&dir=asc", "limit=3&sort=net", "limit=3&instrumentType=coinm", "limit=2&held=longer") for i in trades_of(headers, q)}
    still_open = trades_of(headers, "limit=5000&result=open")
    for n, i in enumerate(sorted(some)):
        for place in PLACES:
            compare(who, f"/api/trade-story/{i}", {**headers, "cookie": place})
        compare(who, f"/api/trades/{i}", {**headers, "cookie": PLACES[1]})
        if n % 4 == 0:
            compare(who, f"/api/trade-story/{i}/chart", {**headers, "x-dollars": "1"}, own=("candles", "extremes") if i in still_open else ())  # the last candle is still moving


def writing(demo):
    """Saves the same on both servers, in the demo account only, and puts everything back.
    Only an empty note for 5 May 2019 stays, because the site has no way to delete a day's note."""
    typed = {"exchange": "binance", "market": "futures", "side": "long", "symbol": "sol/usdt", "openedAt": "2026-12-10T09:00:00+03:00", "quantity": 1.5, "entryPrice": 101.37}
    done = {**typed, "side": "short", "closedAt": "2026-12-11T09:30:15.123Z", "exitPrice": 99.1234567, "fees": 0.45, "leverage": 3, "notes": " typed "}
    own = ("id", "createdAt")
    for body in (typed, done, {**done, "pnl": -7.5, "exchange": "manual", "market": "spot", "side": "long", "leverage": 1}, {**typed, "symbol": "BTC-USDT-SWAP", "exchange": "okx"}):
        numbers = [s["id"] for s in compare("demo", "/api/trades", demo, "POST", body, own)]
        each = [f"/api/trades/{n}" for n in numbers]
        compare("demo", each, demo, own=own)
        compare("demo", each, demo, "PUT", {**done, "symbol": "ETHUSDT", "notes": None}, own)
        compare("demo", each, demo, "PUT", {**done, "exitPrice": None})
        compare("demo", [f"/api/trade-story/{n}/journal" for n in numbers], demo, "PUT", {"mood": "anxious", "planFollowed": False})
        compare("demo", [f"/api/tba/trades/{n}/tags" for n in numbers], demo, "POST", {"tag": "a/b ä"}, ("tradeId",))
        compare("demo", [f"/api/tba/trades/{n}/tags/a%2Fb%20%C3%A4" for n in numbers], demo, "DELETE", own=("tradeId",))
        compare("demo", each, demo, own=own)
        compare("demo", each, WHO["real"], "DELETE")  # someone else's trade
        compare("demo", each, demo, "DELETE")
        compare("demo", each, demo, "DELETE")
    for body in ({}, [], {**typed, "more": 1}, {**typed, "quantity": 0}, {**typed, "market": "spot", "side": "short"}, {**typed, "symbol": "<b>"}, {**typed, "openedAt": "2008-01-01T00:00:00Z"}, {**done, "closedAt": typed["openedAt"]}):
        compare("demo", "/api/trades", demo, "POST", body)
    trade = trades_of(demo, "limit=1&addedByHand=0")[0]
    before = old.get(f"/api/trade-story/{trade}", headers=demo).json()
    story, tags = f"/api/trade-story/{trade}", f"/api/tba/trades/{trade}/tags"
    for note in ("Waited for the retest", "x" * 5000, "", 5, before["trade"]["remarks"] or ""):
        compare("demo", f"{story}/note", demo, "PUT", {"note": note})
        compare("demo", story, demo)
    for words in ({"mood": "focused"}, {"planFollowed": True}, {"mood": "rich"}, {}, {k: before["trade"][k] for k in ("mood", "planFollowed")}):
        compare("demo", f"{story}/journal", demo, "PUT", words)
    for tag in ("Compared", "Compared", 5):
        compare("demo", tags, demo, "POST", {"tag": tag})
    compare("demo", f"{tags}/Compared", demo, "DELETE")
    for who in ({}, WHO["real"], WHO["example"]):
        compare("someone else", f"{story}/note", who, "PUT", {"note": "no"})
        compare("someone else", tags, who, "POST", {"tag": "no"})
        compare("someone else", "/api/trades", who if who is not WHO["real"] else {}, "POST", typed)
    empty = "2019-05-05"
    for note in ({"notes": "calm", "emotionalState": "focused", "planFollowed": True, "sleepQuality": "good", "marketContext": "flat"}, {"notes": "only this"}, {"sleepQuality": "deep"}, {}):
        compare("demo", f"/api/tba/journal/{empty}", demo, "PUT", note, ("createdAt",))
        compare("demo", f"/api/tba/day/{empty}", demo)
    compare("example", f"/api/tba/journal/{empty}", WHO["example"], "PUT", {"notes": "no"})
    for name in ("trades/import", "trades/import/x"):  # not moved: must reach the older server
        compare("demo", f"/api/{name}", demo, "POST", {})


server = subprocess.Popen([sys.executable, "-m", "traderboard"], cwd=folder, env=env, stdout=open(log, "w"), stderr=subprocess.STDOUT)
try:
    for _ in range(60):
        try:
            if new.get("/api/healthz").status_code == 200:
                break
        except httpx.HTTPError:
            time.sleep(0.25)
    for who, sign_in in WHO.items():
        slow = {}
        for path in (q for q in QUESTIONS if only not in PARTS and only in q):
            for place in PLACES:
                t = compare(who, path, {**sign_in, "cookie": place})
                address = path.split("?")[0]
                slow[address] = max(slow.get(address, (0, 0)), (t[1], t[0]))
        print(who, "slowest, Python / older, ms:", ", ".join(f"{a} {p:.0f}/{o:.0f}" for a, (p, o) in slow.items()))
        if only in ("", "one"):
            one_by_one(who, sign_in)
    if only in ("", "write"):
        writing(WHO["demo"])
    if only in ("", "rest"):
        demo = WHO["demo"]
        compare("nobody", "/api/board?tiles=month", {})
        compare("example", "/api/guide", {"x-example": "1"}, "POST", {"hidden": True})
        compare("example", "/api/settings", {"x-example": "1"}, "PUT", {"theme": "light"})
        for body in ({}, [], {"hidden": "yes"}, {"reviewSeen": False}, {"hidden": True, "more": 1}, {"hidden": True}, {"hidden": False, "reviewSeen": True}, {"hidden": True}):
            compare("demo", "/api/guide", demo, "POST", body)
        # Passed on unchanged: pages, files and every other address.
        for path, h in (("/", {}), ("/logo.svg", {}), ("/api/healthz", {}), ("/api/feedback", demo), ("/api/nope", demo)):
            h = {**h, "host": "traderboard.test"}
            a, b = old.get(path, headers=h), new.get(path, headers=h)
            skip = {"date", "x-request-id", "keep-alive", "connection", "transfer-encoding"}
            ok = a.status_code == b.status_code and a.content == b.content and {k: v for k, v in a.headers.items() if k not in skip} == {k: v for k, v in b.headers.items() if k not in skip}
            asked, bad = asked + 1, bad + (not ok)
            if not ok:
                print("passed on", path, a.status_code, b.status_code, "DIFFERENT")
finally:
    server.terminate()
    server.wait(10)
print(f"{asked} questions:", "ALL THE SAME" if not bad else f"{bad} DIFFER")
