"""Draws the sharing banners: one line from trader-behavior/src/lib/lines.ts and one drawing each.

    python scripts/banners.py [sheet.jpg [--sheet]]      (needs Microsoft Edge or Chrome)
    python scripts/banners.py --previews                 (only the one of link previews, in the other languages)

Writes trader-behavior/public/share/<id>.jpg, 2400 by 1260 pixels, and on request one sheet with all of them (--sheet: only that one).
Link previews show "opponent", so that one is drawn in every language that can be chosen: share/opponent-ar.jpg.
Every number in the drawings is invented.
"""
import base64, math, os, random, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from html import escape
from pathlib import Path

SITE = Path(__file__).resolve().parents[1] / "artifacts" / "trader-behavior"
LINES = [(i, l, m) for i, l, m in re.findall(r'\{ id: "(\w+)", line: "([^"]+)", more: "([^"]*)" \}', (SITE / "src/lib/lines.ts").read_text("utf8"))]
LOGO = (SITE / "src/components/Logo.tsx").read_text("utf8")
ROOK, SQUARES, TRADER, BOARD, MOVE = (re.search(rf'{n} = "([^"]+)"', LOGO).group(1) for n in ("ROOK", "SQUARES", "TRADER", "BOARD_WORD", "MOVE"))
N, C, SOFT, G, D, Y, GOLD = "#0F1C37", "#F1EDE3", "#AEBBD6", "#34C78A", "#FF7A70", "#F2B23E", "#E0C485"
LIGHT, DARK, SLAB = "#35579A", "#22396B", "#091127"
W, H = 1200, 630
PIECES = {n: base64.b64encode(f.read_bytes()).decode() for n, f in (("ivory", Path(__file__).with_name("rook-ivory.webp")), ("navy", Path(__file__).with_name("rook-navy.webp")), ("board", SITE / "src/assets/rook-board.webp"))}


def text(x, y, s, size=18, fill="#fff", weight=600, anchor="middle", halo=None):
    edge = f' stroke="{halo}" stroke-width="5" paint-order="stroke" stroke-linejoin="round"' if halo else ""
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" font-weight="{weight}" text-anchor="{anchor}"{edge}>{escape(s)}</text>'


def shade(c, t, to=N):
    a, b = ([int(v[i:i + 2], 16) for i in (1, 3, 5)] for v in (c, to))
    return "#" + "".join(f"{round(x + (y - x) * t):02x}" for x, y in zip(a, b))


def glow(x, y, r):
    return f'<radialGradient id="g{x}{y}" gradientUnits="userSpaceOnUse" cx="{x}" cy="{y}" r="{r}"><stop stop-color="#2A4073" stop-opacity=".7"/><stop offset="1" stop-color="{N}" stop-opacity="0"/></radialGradient><rect width="{W}" height="{H}" fill="url(#g{x}{y})"/>'


def rook(x, y, k, fill=C):
    """The 3D rook (scripts/rook.mjs) standing on (x, y), k times the size of the outline in Logo.tsx."""
    return piece("navy" if fill == N else "ivory", x, y, 16.4 * k, 1.5020, 1.445)


def piece(name, x, y, w, shape, foot):
    """A picture of the rook, w across. shape: its height, foot: how far down it stands, both in widths."""
    return f'<image href="data:image/webp;base64,{PIECES[name]}" x="{x - w / 2:.1f}" y="{y - w * foot:.1f}" width="{w:.1f}" height="{w * shape:.1f}"/>'


def pill(x, y, mark, r=16):
    fill = {"!": G, "!!": G, "?": Y, "??": D}[mark]
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{fill}" stroke="#fff" stroke-width="2.5"/>' + text(x, y + r * .38, mark, r * 1.15, N, 700)


class Iso:
    """A chessboard seen from a corner: x runs down to the right, y down to the left, z up."""
    def __init__(s, cx=872, cy=215, a=37.5, b=21): s.cx, s.cy, s.a, s.b = cx, cy, a, b
    def p(s, x, y, z=0): return s.cx + (x - y) * s.a, s.cy + (x + y) * s.b - z
    def poly(s, pts, fill, more=""): return '<path d="M' + "L".join(f"{u:.1f} {v:.1f}" for u, v in (s.p(*q) for q in pts)) + f'Z" fill="{fill}" {more}/>'

    def board(s, tile=None):
        out = s.poly([(0, 8), (8, 8), (8, 8, -18), (0, 8, -18)], SLAB) + s.poly([(8, 8), (8, 0), (8, 0, -18), (8, 8, -18)], "#060c1a")
        for c in range(8):
            for r in range(8):
                out += s.poly([(c, r), (c + 1, r), (c + 1, r + 1), (c, r + 1)], (tile or {}).get((c, r)) or (DARK if (c + r) % 2 else "#4C6DAE"))
        return out + s.poly([(0, 0), (8, 0), (8, 8), (0, 8)], "none", f'stroke="{GOLD}" stroke-width="1.5"')

    def block(s, x0, y0, x1, y1, z0, z1, c, more=""):
        return (s.poly([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], shade(c, .28), more) + s.poly([(x1, y1, z0), (x1, y0, z0), (x1, y0, z1), (x1, y1, z1)], shade(c, .5), more)
                + s.poly([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], c, more))

    def box(s, c, r, z0, z1, col, w=.9, more=""):
        o = (1 - w) / 2
        return s.block(c + o, r + o, c + 1 - o, r + 1 - o, z0, z1, col, more)

    def candle(s, c, r, z0, z1, col, wick=12, ghost=False):
        """Solid when the price fell, glass when it rose, dashed when nobody took it."""
        x, y = s.p(c + .5, r + .5)
        glass = "" if col == D and not ghost else f'fill-opacity="{.12 if ghost else .34}" stroke="{col}" stroke-width="2" stroke-linejoin="round"' + (' stroke-dasharray="5 5" stroke-opacity=".95"' if ghost else "")
        line = lambda a, b: "" if ghost else f'<path d="M{x:.1f} {y - a:.1f}V{y - b:.1f}" stroke="{col}" stroke-width="3" stroke-linecap="round"/>'
        body = s.box(c, r, z0, z1, col, .5, glass)
        return f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="16" ry="9" fill="#060c1a" opacity="{.2 if ghost else .45}"/>' + line(0, z0) + body + line(z1, z1 + wick)

    def rook(s, c, r, k=3.6, z=0):
        x, y = s.p(c + .5, r + .5, z)
        return piece("board", x + 8.145 * k, y, 34.06 * k, .8506, .6011)


def candles(vals, x0, dx, y, w, up, down, sw=2, first=None):
    """A run of candles from closing prices; y turns a price into a height on the banner."""
    out = ""
    for i, v in enumerate(vals):
        o = vals[i - 1] if i else (first if first is not None else v - 3)
        t, b, col, x = y(max(o, v)), y(min(o, v)), up if v > o else down, x0 + i * dx
        out += f'<path stroke="{col}" d="M{x:.1f} {t - 5 - i * 5 % 9:.1f}V{t:.1f}M{x:.1f} {b:.1f}V{b + 5 + i * 7 % 10:.1f}"/><rect stroke="{col}" x="{x - w / 2:.1f}" y="{t:.1f}" width="{w}" height="{max(b - t, 2):.1f}" rx="1" fill="{"none" if v > o else col}"/>'
    return f'<g stroke-width="{sw}" stroke-linecap="round">{out}</g>'


def smooth(pts):
    """A line through points that is level at each of them."""
    d = f"M{pts[0][0]:.1f} {pts[0][1]:.1f}"
    for (a, b), (c, e) in zip(pts, pts[1:]): d += f"C{(a + c) / 2:.1f} {b:.1f} {(a + c) / 2:.1f} {e:.1f} {c:.1f} {e:.1f}"
    return d


def tiles(x, y, q, cols, rows, light=LIGHT, dark=DARK):
    return "".join(f'<rect x="{x + c * q:.1f}" y="{y + r * q:.1f}" width="{q + .4:.1f}" height="{q + .4:.1f}" fill="{dark if (c + r) % 2 else light}"/>' for c in range(cols) for r in range(rows))


def legend(items, x=62, y=566, ink="#fff"):
    out = ""
    for col, s in items:
        out += f'<rect x="{x}" y="{y - 14}" width="16" height="16" rx="3" fill="{col}"/>' + text(x + 25, y, s, 18, ink, 600, "start")
        x += 62 + len(s) * 9.6
    return out


# Two years of a wild market, 0 to 100, for the banners with a price in them.
WAVE = [50 + 44 * math.exp(-i / 70) * math.sin(i / 60 * math.tau * 3.1) + 5 * math.sin(i * 1.7) for i in range(60)]
# Open and close of eight candles as rows from the top of a board, and the mark of the trade in that column.
RUN = [(6.4, 4.6), (4.6, 2.9), (2.9, .8), (.8, 3.4), (3.4, 5.3), (5.3, 7.1), (7.1, 5.2), (5.2, 3.3)]
MARKS = {0: ("!", 4), 2: ("??", 0), 4: ("??", 5), 5: ("?", 7), 7: ("!!", 3)}


def volumes():
    """Sold and bought in every square the price touched, and the busiest square of each column."""
    rnd, cell, busy = random.Random(21), {}, {}
    for c, (o, k) in enumerate(RUN):
        a, b, up = int(max(0, min(o, k) - .35)), int(min(7, max(o, k) + .35)), k < o
        mid = {2: a, 5: b}.get(c, rnd.randint(a, b))
        for r in range(a, b + 1):
            v = (150 - 38 * abs(r - mid)) * {2: 1.5, 3: 1.35, 5: 1.6}.get(c, 1) * rnd.uniform(.85, 1.1)
            share = rnd.uniform(.56, .72) if rnd.random() < .85 or c == 7 else rnd.uniform(.4, .48)
            buy = share if up else 1 - share
            cell[c, r] = max(18, round(v * (1 - buy))), max(18, round(v * buy))
        busy[c] = max(range(a, b + 1), key=lambda r: sum(cell[c, r]))
    return cell, busy, max(map(sum, cell.values()))


def opponent(say=str):
    I = Iso(); s = glow(872, 350, 430) + I.board()
    for c, t, h in [(0, "Greed", 96), (2, "Fear", 52), (4, "Revenge", 132), (6, "Hurry", 66)]:
        x, y = I.p(c + .5, .5); s += I.candle(c, 0, 14, h, D) + text(x, y - h - 30, say(t), 21, "#fff", 700, halo=N)
    s += I.rook(0, 7, 4.2)
    for c, t, h in [(2, "Plan", 58), (4, "Patience", 76), (6, "Review", 50)]:
        x, y = I.p(c + .5, 7.5); s += I.candle(c, 7, 14, h, G) + text(x - 26, y + 52, say(t), 19, "#fff", 700, "end", halo=N)
    return s


def board():
    I = Iso(872, 235); s = glow(872, 350, 430) + I.board(); at = lambda i: I.p(i + .5, 7.5 - i)
    z = [(16, 60), (60, 108), (104, 178), (96, 172), (34, 104), (14, 38), (18, 66), (62, 118)]
    leg = lambda a, b, col, dash="": f'<path d="M{at(a)[0]:.1f} {at(a)[1]:.1f}H{at(b)[0]:.1f}" stroke="{col}" stroke-width="6" stroke-linecap="round" {dash}/>'
    s += leg(0, 2, G) + leg(2, 5, D, 'stroke-dasharray="1 13"') + leg(5, 7, G)
    s += "".join(I.candle(i, 7 - i, a, b, D if i in (3, 4, 5) else G) for i, (a, b) in enumerate(z))
    return s + I.rook(6, 6, 4) + legend([(G, "Planned"), (D, "Felt")])


def review():
    q, x0, y0 = 62, 652, 67; s = glow(900, 315, 430) + tiles(x0, y0, q, 8, 8)
    for c, (m, r) in MARKS.items(): s += f'<rect x="{x0 + c * q}" y="{y0 + r * q}" width="{q}" height="{q}" fill="{ {"!": G, "!!": G, "?": Y, "??": D}[m]}" opacity=".55"/>'
    for c, (o, k) in enumerate(RUN):
        x, t, b = x0 + c * q + q / 2, y0 + min(o, k) * q, y0 + max(o, k) * q
        s += f'<path d="M{x} {t - 14:.1f}V{t:.1f}M{x} {b:.1f}V{b + 14:.1f}" stroke="{C}" stroke-width="3" stroke-linecap="round"/><rect x="{x - 12}" y="{t:.1f}" width="24" height="{b - t:.1f}" rx="2" fill="{"none" if k < o else C}" stroke="{C}" stroke-width="3"/>'
    return s + "".join(pill(x0 + (c + 1) * q - 4, y0 + r * q + 4, m, 18) for c, (m, r) in MARKS.items())


def marks():
    q, x0, y0 = 62, 664, 42; cell, busy, top = volumes(); s = glow(900, 315, 430) + tiles(x0, y0, q, 8, 8)
    for (c, r), (a, b) in cell.items():
        x, y = x0 + c * q, y0 + r * q
        s += f'<rect x="{x}" y="{y}" width="{q}" height="{q}" fill="{G if b > a else D}" opacity="{.22 + .6 * (a + b) / top:.2f}"/>' + text(x + q / 2, y + q / 2 + 5, f"{a}×{b}", 13)
    for c in range(8):
        v = sum(sum(n) for (k, _), n in cell.items() if k == c) / 15
        s += f'<rect x="{x0 + c * q + 1.5}" y="{y0 + busy[c] * q + 1.5}" width="{q - 3}" height="{q - 3}" fill="none" stroke="{C}" stroke-width="2.5"/><rect x="{x0 + c * q + 10}" y="{598 - v:.1f}" width="{q - 20}" height="{v:.1f}" rx="2" fill="{G if RUN[c][1] < RUN[c][0] else D}" opacity=".85"/>'
    s += "".join(pill(x0 + (c + 1) * q - 3, y0 + busy[c] * q + 3, m, 15) for c, (m, _) in MARKS.items())
    for i, (m, t, u) in enumerate([("!", "Followed the plan", "Good move"), ("??", "Bought the top in excitement", "Blunder"), ("??", "Doubled the size after a loss", "Blunder"), ("?", "Sold the bottom in fear", "Lesson"), ("!!", "Waited, then kept the plan", "Best move")]):
        s += pill(78, 316 + i * 54, m) + text(110, 323 + i * 54, t, 20, "#fff", 600, "start") + text(596, 322 + i * 54, u, 16, SOFT, 400, "end")
    return s + text(1158, 34, "Example", 14, SOFT, 400, "end")


def shape():
    I = Iso(880, 262, 37, 20.5); s = glow(880, 370, 430) + I.board(); rnd = random.Random(4)
    tall = {(0, 1): 120, (1, 1): 168, (2, 1): 208, (3, 1): 148, (1, 2): 92, (2, 2): 126, (4, 1): 78, (3, 3): 84, (5, 1): 150, (6, 1): 104, (5, 2): 62, (6, 3): 46, (2, 4): 58, (4, 4): 36, (1, 5): 24}
    for k in range(15):
        for c in range(8):
            r = k - c
            if 0 <= r < 8: s += I.box(c, r, 0, tall.get((c, r)) or rnd.choice([6, 10, 16, 22]), D if (c, r) in tall else (LIGHT if (c + r) % 2 else "#5D7DBB"), .94) if (c, r) != (7, 7) else ""
    return s + I.rook(7, 7, 3.4)


def who():
    I = Iso(872, 232); cell, busy, top = volumes(); s = glow(872, 360, 440) + I.board(); high = lambda c, r: 5 + (sum(cell[c, r]) / top) ** 2 * 125
    for k in range(15):
        for c in range(8):
            if (c, k - c) in cell: s += I.box(c, k - c, 0, high(c, k - c), G if cell[c, k - c][1] > cell[c, k - c][0] else D, .92)
    for c, t, col, lift in [(2, "Greed", "#C93A30", 42), (5, "Fear", "#C93A30", 50), (7, "Patience", "#0E7F52", 62)]:
        x, y = I.p(c + .5, busy[c] + .5, high(c, busy[c])); w = len(t) * 10.6 + 28
        s += f'<path d="M{x:.1f} {y:.1f}V{y - lift:.1f}" stroke="#fff" stroke-width="2"/><circle cx="{x:.1f}" cy="{y:.1f}" r="4" fill="#fff"/><rect x="{x - w / 2:.1f}" y="{y - lift - 32:.1f}" width="{w:.1f}" height="32" rx="6" fill="#fff"/>' + text(x, y - lift - 10, t, 18, col, 700)
    return s + legend([(G, "Buyers"), (D, "Sellers")])


def result():
    X = lambda i: 72 + i * 17.9
    s = candles(WAVE, 72, 17.9, lambda v: 400 - v * 1.75, 10, C, C) + f'<path d="M60 512H1140" stroke="{SOFT}" stroke-opacity=".35"/>'
    felt = [58 * math.sin(i / 60 * math.tau * 3.1) * (1 if i < 37 else .09) for i in range(60)]
    s += "".join(f'<rect x="{X(i) - 5:.1f}" y="{512 - max(v, 0):.1f}" width="10" height="{max(abs(v), 2):.1f}" rx="1" fill="{D if i < 37 else G}"/>' for i, v in enumerate(felt))
    for i, y, t, col in [(4.8, 444, "Excitement", "#fff"), (14.5, 595, "Fear", "#fff"), (24.2, 444, "Revenge", "#fff"), (33.9, 595, "Regret", "#fff"), (49, 490, "Calm", G)]: s += text(X(i), y, t, 20, col)
    return s


def edges():
    s = f'<rect y="218" width="{W}" height="104" fill="{D}" opacity=".16"/><rect y="322" width="{W}" height="196" fill="{G}" opacity=".14"/><rect y="518" width="{W}" height="112" fill="{D}" opacity=".16"/>'
    s += f'<g opacity=".34">{candles(WAVE, 40, 16.6, lambda v: 548 - v * 2.55, 9.5, C, C)}</g>'
    line = smooth([(20, 430), (120, 250), (285, 590), (440, 268), (600, 560), (735, 392), (860, 432), (1010, 408), (1180, 420)])
    s += f'<linearGradient id="calm" gradientUnits="userSpaceOnUse" x1="560" x2="720"><stop stop-color="{D}"/><stop offset="1" stop-color="{G}"/></linearGradient><path d="{line}" fill="none" stroke="url(#calm)" stroke-width="7" stroke-linecap="round"/>'
    return s + text(1144, 280, "Greed", 25, "#fff", 700, "end") + text(1144, 366, "In control", 25, G, 700, "end") + text(1144, 584, "Fear", 25, "#fff", 700, "end")


def why():
    s = f'<g opacity=".45">{tiles(0, 214, 92, 14, 5, "#152548", N)}</g>' + candles(WAVE, 72, 17.9, lambda v: 535 - v * 1.95, 10, G, D, 2.4)
    X = lambda i: 72 + i * 17.9
    for i, up, a, b, col in [(5, 1, "Bought the top", "Excitement", D), (15, 0, "Sold the bottom", "Fear", D), (24, 1, "Doubled the size", "Revenge", D), (34, 0, "Broke the plan", "Regret", D), (44, 1, "Kept the plan", "Calm", G)]:
        y = 535 - WAVE[i] * 1.95 + (-24 if up else 24); e = 246 if up else 604
        s += f'<path d="M{X(i):.1f} {y:.1f}V{e}" stroke="{col}" stroke-width="2"/><circle cx="{X(i):.1f}" cy="{y:.1f}" r="5" fill="{col}"/>' + text(X(i) + 12, e + (10 if up else -20), a, 21, "#fff", 700, "start", N) + text(X(i) + 12, e + (32 if up else 2), b, 17, SOFT, 400, "start", N)
    return s


def road():
    pts = [(0, 440), (212, 268), (400, 566), (560, 306), (712, 536), (880, 380), (1200, 380)]; d = smooth(pts)
    grad = lambda i, a: f'<linearGradient id="r{i}" gradientUnits="userSpaceOnUse" x1="700" x2="880"><stop stop-color="{D}" stop-opacity="{a}"/><stop offset="1" stop-color="{G}" stop-opacity="{a}"/></linearGradient>'
    s = grad(1, 1) + grad(2, .2) + f'<path d="{d}V630H0Z" fill="url(#r2)"/><path d="{d}" fill="none" stroke="url(#r1)" stroke-width="6"/>'
    dot = lambda x, y, t, tx, ty, a, col=D: f'<circle cx="{x}" cy="{y}" r="8" fill="{N}" stroke="{col}" stroke-width="4"/>' + text(tx, ty, t, 21, "#fff", 600, a)
    return s + (dot(106, 354, "Hope", 86, 346, "end") + dot(212, 268, "Excitement", 212, 244, "middle") + dot(306, 417, "Worry", 326, 420, "start") + dot(400, 566, "Panic", 400, 604, "middle") + dot(480, 436, "Relief", 460, 440, "end")
                + dot(560, 306, "Revenge", 560, 282, "middle") + dot(712, 536, "Regret", 712, 576, "middle") + dot(930, 380, "Awareness", 930, 354, "middle", G) + dot(1090, 380, "Discipline", 1090, 354, "middle", G))


def emotions():
    q, x0, rnd = 78.75, 570, random.Random(8); s = f'<rect width="{W}" height="{H}" fill="{C}"/>' + tiles(x0, 0, q, 8, 8, "#29457C", N)
    felt = {(2, 0), (3, 0), (5, 0), (1, 1), (4, 1), (6, 1), (1, 2), (2, 2), (6, 2), (3, 3), (5, 3), (4, 4), (3, 5)}
    for c in range(8):
        for r in range(8):
            x, y, h, up = x0 + (c + .5) * q, (r + .5) * q, rnd.randint(18, 40), rnd.random() < (.3 if (c, r) in felt else .62)
            if (c, r) in felt: s += f'<rect x="{x0 + c * q}" y="{r * q}" width="{q}" height="{q}" fill="#D8483C"/>'
            s += f'<g stroke="{C}" stroke-width="2.4" opacity="{1 if (c, r) in felt else .75}"><path d="M{x} {y - h / 2 - 9}V{y - h / 2}M{x} {y + h / 2}V{y + h / 2 + 9}"/><rect x="{x - 7}" y="{y - h / 2}" width="14" height="{h}" fill="{"none" if up else C}"/></g>'
    return s + legend([("#D8483C", "Emotion"), ("#29457C", "Plan")], ink=N)


def answers():
    s = f'<g opacity=".5">{tiles(0, 0, 90, 14, 7, "#152548", N)}</g>'
    for x, a, b in [(60, "Analysis", "What happened"), (612, "Behavior", "Why it happened")]:
        s += f'<rect x="{x}" y="196" width="528" height="386" rx="14" fill="#fff"/>' + text(x + 30, 240, a, 25, N, 700, "start") + text(x + 30, 268, b, 18, "#5B6780", 400, "start") + text(x + 498, 238, "Example", 15, "#5B6780", 400, "end")
    s += candles([20, 24, 30, 28, 38, 46, 58, 66, 78, 88, 96, 84, 72, 66, 50, 34, 38, 26, 14, 6, 12, 10, 22, 34, 44, 40, 54, 66, 78, 74], 98, 15.6, lambda v: 548 - v * 2.35, 9, "#0E8F5C", "#D8483C", 2.2)
    for i, (t, m, w, good) in enumerate([("Bigger trades after a loss", "$ 1,240", 1, 0), ("Losing trades held too long", "$ 860", .69, 0), ("Too many trades in a day", "$ 410", .33, 0), ("Trades that followed the plan", "$ 1,930", 1, 1)]):
        y, col = 318 + i * 66, "#0E8F5C" if good else "#C93A30"
        s += text(642, y, t, 19, N, 600, "start") + text(1110, y, m, 20, col, 700, "end") + f'<rect x="642" y="{y + 12}" width="468" height="9" rx="4.5" fill="#EDEDED"/><rect x="642" y="{y + 12}" width="{468 * w:.0f}" height="9" rx="4.5" fill="{col}"/>'
    return s


def patience():
    I = Iso(872, 235); s = glow(872, 360, 430) + I.board({(7, 4): GOLD})
    a, b = I.p(1.4, 4.5), I.p(7, 4.5)
    s += "".join(I.candle(c, 2, 12, h, SOFT, ghost=True) for c, h in [(1, 96), (3, 126), (5, 84)])
    s += f'<path d="M{a[0]:.1f} {a[1]:.1f}L{b[0]:.1f} {b[1]:.1f}" stroke="{GOLD}" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 14"/>'
    return s + I.rook(0, 4, 4.6) + I.candle(7, 4, 16, 92, G)


def swing():
    s = candles([50 + (v - 50) * 1.15 for v in WAVE], 72, 17.9, lambda v: 540 - v * 2.35, 10, SOFT, SOFT, 2.2).replace("<g ", '<g opacity=".55" ', 1)
    line = f'<path d="M60 422H1066" stroke="{G}" stroke-linecap="round" '
    return s + line + 'stroke-width="22" opacity=".18"/>' + line + 'stroke-width="7"/>' + f'<rect x="1040" y="422" width="100" height="12" rx="3" fill="{GOLD}"/>' + rook(1090, 423, 5.4)


def remember():
    q, x0, y0, rnd = 46, 606, 84, random.Random(11); s = glow(880, 315, 430)
    hit = [(1, 7), (2, 5), (3, 6), (4, 3), (5, 5), (6, 2), (7, 4), (8, 1), (9, 3), (10, 0)]; mid = lambda c, r: (x0 + c * q + 20, y0 + r * q * 1.26 + 20)
    for c in range(12):
        for r in range(8):
            x, y = mid(c, r); col = D if (c, r) in hit else rnd.choice([LIGHT, "#29457C", DARK, "#2C5E73", "#2F7F72"])
            s += f'<rect x="{x - 20}" y="{y - 20:.1f}" width="40" height="40" rx="7" fill="{col}"/>'
    s += '<path d="M' + "L".join(f"{x:.1f} {y:.1f}" for x, y in (mid(*h) for h in hit)) + f'" fill="none" stroke="{GOLD}" stroke-width="4" stroke-linejoin="round"/>'
    return s + "".join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7" fill="{N}" stroke="{GOLD}" stroke-width="4"/>' for x, y in (mid(*h) for h in hit))


def behind():
    k, x, y, rnd = 26.5, 880, 602, random.Random(5); put = f'transform="translate({x} {y}) scale({k}) translate(-16 -26.45)"'
    s = glow(880, 330, 430) + f'<clipPath id="rk"><path {put} d="{ROOK}"/></clipPath><path {put} d="{ROOK}" fill="#0B152C"/><g clip-path="url(#rk)">'
    for c in range(27):
        top = 30 + rnd.randint(0, 40)
        while top < 610:
            h = rnd.randint(16, 58); up = rnd.random() < .55; col = rnd.choice([C, C, G, G]) if up else rnd.choice([C, D, D]); u = 672 + c * 16
            s += f'<g stroke="{col}" stroke-width="2.2"><path d="M{u} {top - 7}V{top}M{u} {top + h}V{top + h + 7}"/><rect x="{u - 4.5}" y="{top}" width="9" height="{h}" rx="1" fill="{"none" if up else col}"/></g>'
            top += h + 20
    return s + f'</g><path {put} d="{ROOK}" fill="none" stroke="{GOLD}" stroke-width=".12" stroke-linejoin="round"/>'


def check():
    q, x0 = 105, 576; s = tiles(x0, 0, q, 6, 6); at = lambda c, r: (x0 + (c + .5) * q, (r + .5) * q)
    s += f'<rect x="{x0 + 3 * q}" y="{q}" width="{q}" height="{4 * q}" fill="{GOLD}" opacity=".3"/>'
    for c, r, t, hot in [(3, 1, "Revenge", 1), (1, 0, "Greed", 0), (5, 2, "Fear", 0), (0, 3, "Hurry", 0)]:
        x, y = at(c, r); s += f'<circle cx="{x}" cy="{y}" r="46" fill="{D}" opacity="{1 if hot else .5}"/>' + text(x, y + 7, t, 21, N if hot else "#fff", 700)
        if hot: s += f'<circle cx="{x}" cy="{y}" r="54" fill="none" stroke="{GOLD}" stroke-width="4"/>'
    x, y = at(3, 5); s += f'<path d="M{x} {y - 74}V{q * 2 + 26}" stroke="{GOLD}" stroke-width="6" stroke-linecap="round"/><path d="M{x - 15} {q * 2 + 40}L{x} {q * 2 + 22}L{x + 15} {q * 2 + 40}" fill="none" stroke="{GOLD}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'
    return s + rook(x, y + 42, 4.9)


def calm():
    rnd = random.Random(3); pts = [(i * 14, 470 + (rnd.uniform(-1, 1) * 105 * max(0, 1 - i / 44) ** 1.3)) for i in range(56)] + [(1000, 470)]
    d = "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in pts)
    s = f'<rect width="{W}" height="{H}" fill="{C}"/><linearGradient id="q" gradientUnits="userSpaceOnUse" x1="250" x2="640"><stop stop-color="#D8483C"/><stop offset="1" stop-color="#0E8F5C"/></linearGradient>'
    return s + f'<path d="{d}H1010" fill="none" stroke="url(#q)" stroke-width="6" stroke-linejoin="round"/><rect x="996" y="467" width="150" height="14" rx="4" fill="{N}"/>' + rook(1071, 468, 7.4, N)


def revenge():
    """The calm banner turned round: a level line that runs wild."""
    rnd = random.Random(12); pts = [(262 + i * 14, 470 + rnd.uniform(-1, 1) * 125 * min(1, i / 44) ** 1.2) for i in range(69)]
    s = f'<linearGradient id="v" gradientUnits="userSpaceOnUse" x1="330" x2="700"><stop stop-color="{G}"/><stop offset="1" stop-color="{D}"/></linearGradient><path d="M120 470H262L' + "L".join(f"{x:.1f} {y:.1f}" for x, y in pts)
    return s + f'" fill="none" stroke="url(#v)" stroke-width="6" stroke-linejoin="round"/><rect x="60" y="467" width="150" height="14" rx="4" fill="{GOLD}"/>' + rook(135, 468, 8.4)


def slow():
    """A crowd of hurried trades thins out to a few steady ones."""
    rnd, x, gap, s = random.Random(4), 20, 13, f'<rect width="{W}" height="{H}" fill="{C}"/>'
    while x < 960:
        t = min(1, x / 620); h = 74 + (1 - t) * rnd.uniform(-52, 110)
        s += f'<rect x="{x:.1f}" y="{560 - h:.1f}" width="9" height="{h:.1f}" rx="4.5" fill="{shade("#D8483C", t, "#0E8F5C")}"/>'
        x += gap; gap *= 1.115
    return s + f'<rect x="996" y="558" width="150" height="14" rx="4" fill="{N}"/>' + rook(1071, 559, 8.4, N)


def breathe():
    s = "".join(f'<circle cx="600" cy="500" r="{q}" fill="{G}" opacity="{o}"/><circle cx="600" cy="500" r="{q}" fill="none" stroke="{G}" stroke-width="2" opacity="{o * 3.2:.2f}"/>' for q, o in [(560, .05), (430, .07), (310, .1), (200, .15), (110, .24)])
    return s + rook(600, 572, 7.4)


def yours():
    I = Iso(600, 318, 76, 34); a, b = I.p(1.5, 3.5), I.p(4, 3.5)
    return glow(600, 480, 560) + I.board({(4, 3): GOLD}) + f'<path d="M{a[0]:.1f} {a[1]:.1f}L{b[0]:.1f} {b[1]:.1f}" stroke="{GOLD}" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 20"/>' + I.rook(1, 3, 7.4)


def straight():
    """The rook goes in a line; the hurry beside it does not."""
    rnd = random.Random(6); wild = "L".join(f"{x} {425 + rnd.uniform(-1, 1) * 92:.1f}" for x in range(250, 1040, 26))
    s = f'<rect width="{W}" height="{H}" fill="{C}"/>' + tiles(0, 530, 100, 12, 1, N, "#DDD5C3") + f'<rect x="1000" y="530" width="100" height="100" fill="{GOLD}"/>'
    return s + f'<path d="M{wild}" fill="none" stroke="#D8483C" stroke-width="4" stroke-linejoin="round" opacity=".38"/><path d="M236 425H1050V498" fill="none" stroke="#0E8F5C" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M1034 484L1050 502L1066 484" fill="none" stroke="#0E8F5C" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>' + rook(150, 531, 9, N)


def plan():
    """Three answers on the way to the square."""
    s = f'<rect width="{W}" height="{H}" fill="{C}"/><path d="M250 455H1010" stroke="{N}" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 16"/>'
    for x, t in [(400, "The reason"), (610, "The size"), (820, "The exit")]:
        s += f'<circle cx="{x}" cy="455" r="40" fill="#0E8F5C" stroke="{C}" stroke-width="12"/><path d="M{x - 16} 456L{x - 4} 469L{x + 18} 442" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' + text(x, 543, t, 25, N)
    return s + f'<rect x="1000" y="395" width="120" height="120" rx="10" fill="{GOLD}"/>' + text(1060, 543, "The move", 25, N) + rook(150, 548, 9, N)


def lesson():
    I = Iso(842, 268, 40, 21); s = glow(860, 360, 440)
    for i in reversed(range(8)): s += I.block(2, 7 - i, 6, 8 - i, -40, 10 + i * 30, D if i in (1, 2, 4) else G if i == 7 else "#5D7DBB")
    return s + I.rook(3.5, 0, 4.4, 220)


def fingerprint():
    rnd, cx, cy = random.Random(9), 880, 318; s = glow(880, 315, 430)
    for k in range(14):
        rx, ry, a = 14 + k * 17, 18 + k * 20.5, rnd.uniform(0, 40)
        end = a + 360
        while a < end - 6:
            b = min(a + rnd.uniform(700, 2600) / rx, end - 3); m = (a + b) / 2 % 360
            col = D if 205 < m < 262 or 28 < m < 62 else G if 300 < m < 345 or 120 < m < 150 else SOFT
            p = lambda t: (cx + rx * math.cos(math.radians(t)) + 7 * math.sin(k * .7), cy + ry * math.sin(math.radians(t)))
            (x1, y1), (x2, y2) = p(a), p(b)
            s += f'<path d="M{x1:.1f} {y1:.1f}A{rx:.1f} {ry:.1f} 0 {int(b - a > 180)} 1 {x2:.1f} {y2:.1f}" fill="none" stroke="{col}" stroke-width="7.5" stroke-linecap="round" opacity="{.45 if col == SOFT else 1}"/>'
            a = b + 900 / rx / 4 + 6
    return s


# Where the words stand: beside the drawing, above it, or large on ivory.
TOP, BIG = {"result", "edges", "why", "road", "swing", "answers"}, {"calm": 128, "revenge": 92, "slow": 150, "breathe": 96, "yours": 190, "straight": 134, "plan": 122}
IVORY = {"emotions", "calm", "slow", "straight", "plan"}
# The words of "opponent" that src/lib/phrases does not have, or has for something else ("Review" is a kind of study there), and letters that Philosopher lacks.
OWN = {"ar": {"Plan": "خطة", "Patience": "صبر", "Review": "مراجعة"}, "tr": {"Plan": "Plan", "Review": "Değerlendirme"}, "es": {"Plan": "Plan"}, "pt": {"Plan": "Plano"}, "fr": {"Plan": "Plan"}, "zh": {"Plan": "计划", "Review": "复盘"}, "ko": {"Plan": "계획", "Review": "복기"}, "ru": {"Plan": "План"}}
LETTERS = {"ar": "IBM Plex Sans Arabic", "zh": "Noto Sans SC", "ko": "Noto Sans KR"}


def preview(lang):
    """The banner of link previews in another language. Arabic reads from the right, so there the board stands on the left."""
    said = (SITE / f"src/lib/phrases/{lang}.ts").read_text("utf8")
    say = lambda s: OWN[lang].get(s) or re.search(rf'^\s*"{re.escape(s)}": "([^"]+)"', said, re.M).group(1)
    line, more = next(l[1:] for l in LINES if l[0] == "opponent"); letters = LETTERS.get(lang)
    head = f"<link rel=stylesheet href='https://fonts.googleapis.com/css2?family={letters.replace(' ', '+')}:wght@400;700&display=block'><style>section,section h1{{font-family:'{letters}'}}</style>" if letters else ""
    return head + banner("opponent", say(line), say(more).replace("O TraderBoard", "O\xa0TraderBoard"), say).replace("<section", f'<section lang="{lang}" dir="{"rtl" if lang == "ar" else "ltr"}"', 1)


def banner(i, line, more, *say):
    at = "top" if i in TOP else "big" if i in BIG else "list" if i == "marks" else "side"
    name = f'<svg class="logo" viewBox="0 -1 214 34"><svg width="32" height="32"><rect width="32" height="32" rx="7.5" fill="#15294F"/><path d="{SQUARES}" fill="#29457C" clip-path="inset(0 round 7.5px)"/>{piece("ivory", 16, 16, 16, 1.5020, .751)}<rect x=".4" y=".4" width="31.2" height="31.2" rx="7.1" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width=".8"/></svg><svg x="42" y="5.5" width="171.6" height="21" viewBox="0 33 566 69"><path d="{TRADER + BOARD}" fill="{N if i in IVORY else C}"/><path d="{MOVE}" fill="{"#96691A" if i in IVORY else GOLD}"/></svg></svg>'
    size = f' style="font-size:{BIG[i]}px"' if i in BIG else ""
    return f'<section class="{at}{" ivory" if i in IVORY else ""}"><svg viewBox="0 0 {W} {H}">{globals()[i](*say)}</svg>{name}<div><h1{size}>{escape(line)}</h1>{f"<p>{escape(more)}</p>" if more else ""}</div></section>'


CSS = f"""*{{margin:0;box-sizing:border-box}}body{{display:flex;flex-wrap:wrap}}section{{position:relative;width:{W}px;height:{H}px;overflow:hidden;background:{N};color:#fff;font-family:'Open Sans'}}
section>svg:first-child{{position:absolute;inset:0;width:{W}px;height:{H}px}}.logo{{position:absolute;left:60px;top:48px;height:46px;width:290px}}.ivory{{color:{N}}}
div{{position:absolute;left:60px;top:130px;width:500px;height:400px;display:flex;flex-direction:column;justify-content:center}}h1{{font:700 62px/1.04 Philosopher;text-wrap:balance}}p{{margin-top:22px;font-size:23px;line-height:1.45;color:{SOFT};text-wrap:balance;max-width:480px}}.ivory p{{color:#2B344A}}
.top .logo{{left:auto;right:60px;top:52px;height:38px;width:239px}}.top div{{top:42px;height:auto;width:800px}}.top h1{{font-size:54px}}
.list div{{top:122px;height:auto}}.list h1{{font-size:58px}}.big div{{top:130px;height:auto;width:1080px}}.big h1{{line-height:1}}
[lang=ar] h1{{line-height:1.3}}[lang=ar] p{{font-size:25px}}[lang=ar] text{{font-size:25px}}[lang=zh] h1{{font-size:76px;line-height:1.2;max-width:6em;text-wrap:wrap}}[lang=ko] h1{{line-height:1.25}}[lang=ko] div{{word-break:keep-all}}
[dir=rtl] :is(.logo,div){{left:auto;right:60px}}[dir=rtl]>svg:first-child{{transform:scaleX(-1)}}[dir=rtl] text{{direction:ltr;transform-box:fill-box;transform-origin:center;transform:scaleX(-1)}}"""


HEAD = f"<!doctype html><meta charset=utf-8><link rel=stylesheet href='https://fonts.googleapis.com/css2?family=Philosopher:wght@700&family=Open+Sans:wght@400;600;700&display=block'><style>{CSS}</style>"


def picture(html, out, w, h, scale):
    """The browser draws the page and saves it as a picture."""
    edge = next(p for p in (r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Google\Chrome\Application\chrome.exe", "/usr/bin/chromium", "/usr/bin/google-chrome") if os.path.exists(p))
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        page = Path(tmp, "page.html"); page.write_text(HEAD + html, "utf8")
        subprocess.run([edge, "--headless=new", "--hide-scrollbars", f"--force-device-scale-factor={scale}", "--virtual-time-budget=6000", f"--user-data-dir={tmp}/profile", f"--window-size={w},{h}", f"--screenshot={out}", page.as_uri()], check=True, capture_output=True, timeout=60)


def main():
    out = SITE / "public/share"; out.mkdir(exist_ok=True)
    jobs = [(banner(*l), out / f"{l[0]}.jpg", W, H, 2) for l in LINES]
    chosen = re.findall(r'"(\w+)"', re.search(r"LANGS: Lang\[\] = (.+)", (SITE / "src/lib/languages.ts").read_text("utf8")).group(1))
    others = [(preview(l), out / f"opponent-{l}.jpg", W, H, 2) for l in chosen if l != "en"]
    if sys.argv[1:] == ["--previews"]: jobs = others
    elif len(sys.argv) > 1: jobs = [("".join(j[0] for j in jobs), Path(sys.argv[1]).resolve(), 2 * W, H * math.ceil(len(LINES) / 2), .75)] + (jobs + others if "--sheet" not in sys.argv else [])
    else: jobs += others
    with ThreadPoolExecutor(4) as pool: list(pool.map(lambda j: picture(*j), jobs))
    sizes = [f.stat().st_size // 1024 for f in out.glob("*.jpg")]
    print(len(sizes), "banners,", sum(sizes), "KB in all, largest", max(sizes, default=0), "KB")


if __name__ == "__main__":
    main()
