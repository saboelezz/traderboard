import { memo, useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { Check, Hourglass, RotateCcw, Star, UserRound, Zap } from "lucide-react";
import { at, BareBoard, Block, BOARD_BOX, Money, type FigureProps } from "@/components/HabitBoard";
import { css, hex, LiveCanvas, mix, noMotion, rgb, type Draw } from "@/components/HeroLight";
import { boardRook, Rook, ROOK, rookBox } from "@/components/Logo";
import { Slider } from "@/components/ui/slider";
import { MARK, MoveMark, type Mark } from "@/components/VolumeBoard";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** The living figures beside the feelings board on the landing page: the accounts, the costs, the hours, the review, the calm and the trader. Every number in them is invented. */
const [, , WIDE, HIGH] = BOARD_BOX.split(" ").map(Number);
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const SLIDE = "py-2 [&>span:first-child]:bg-white/25 [&>span:first-child>span]:bg-brand-cream";
const Under = ({ children }: { children: ReactNode }) => <figcaption className="mt-2 space-y-3">{children}</figcaption>;
const Told = ({ children }: { children: ReactNode }) => <p aria-live="polite" className="min-h-12 text-balance text-center leading-relaxed text-white/90">{children}</p>;
const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white [&_svg]:h-4 [&_svg]:w-4", on ? "border-brand-cream bg-brand-cream text-brand" : "border-white/25 text-white hover:border-white/60")}>{children}</button>
);

/** Follows `to` smoothly instead of jumping there. `speed`: how eager it is. `round`: the number that is the same as 0 again, like 24 on a clock. */
function useGlide(to: number, speed: number, round?: number) {
  const [now, setNow] = useState(to), value = useRef(to);
  useEffect(() => {
    if (noMotion()) { value.current = to; setNow(to); return; }
    let frame = 0, before = performance.now();
    const goal = round ? to + Math.round((value.current - to) / round) * round : to;
    const tick = (t: number) => {
      value.current += (goal - value.current) * (1 - Math.exp(-(t - before) / 1000 * speed)); before = t;
      const done = Math.abs(goal - value.current) < 0.002;
      if (done) value.current = goal;
      setNow(value.current);
      if (!done) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, speed, round]);
  return now;
}

/** The rook's picture, for the drawings that move all the time. */
const rookPicture = Object.assign(new Image(), { src: boardRook }), ROOK_BOX = rookBox(0, 0, 84);
const LIGHT_SQUARE = rgb("#4c6dae"), DARK_SQUARE = rgb("#28427c"), DEEP = rgb("#091127");
/** One square of the board as a block: the back corner of its top at x, y, and its sides `down` long. */
function paintBlock(ctx: CanvasRenderingContext2D, x: number, y: number, down: number, face: ReturnType<typeof rgb>) {
  const side = (to: number, dark: number) => { ctx.fillStyle = css(mix(face, DEEP, dark)); ctx.beginPath(); ctx.moveTo(x + to, y + 21); ctx.lineTo(x, y + 42); ctx.lineTo(x, y + 42 + down); ctx.lineTo(x + to, y + 21 + down); ctx.fill(); };
  side(-42, 0.45); side(42, 0.64);
  ctx.fillStyle = css(face); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 42, y + 21); ctx.lineTo(x, y + 42); ctx.lineTo(x - 42, y + 21); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgb(255 255 255 / .1)"; ctx.lineWidth = 0.8; ctx.stroke();
}
/** The rook standing with its foot at x, y. */
function paintRook(ctx: CanvasRenderingContext2D, x: number, y: number, tilt = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
  if (rookPicture.naturalWidth) ctx.drawImage(rookPicture, ROOK_BOX.x, ROOK_BOX.y, ROOK_BOX.width, ROOK_BOX.height);
  ctx.restore();
}

/* ── THE ACCOUNTS ── trades from everywhere fall onto one board. */
const PLACES = ["Binance", "Bybit", "OKX", "KuCoin", "Bitget", "MetaTrader"] as const;
/** Which place each of the 64 trades came from, mixed as they are in a real month, and how high it stands. */
const CAME = Array.from({ length: 64 }, (_, i) => ({ from: Math.floor(Math.abs(Math.sin(i * 12.99 + 4) * 437.58) % 1 * 6), h: 16 + (i * 37 % 11) * 5.4 }));
const PLACE_MOOD = ["#3f6fc4", "#3b7fc9", "#3a8fc4", "#389cba", "#36a3ac", "#34a89e"];

export function AccountsBoard({ on, play, drawn, onMood }: FigureProps) {
  const [here, setHere] = useState<number[]>([0, 5]);
  useEffect(() => { if (on) onMood(here.length ? PLACE_MOOD[here.length - 1] : "#4a4f8c"); }, [on, here, onMood]);
  useEffect(() => {
    if (!on || !play) return;
    let i = 0; setHere([]);
    const next = setInterval(() => { if (i < PLACES.length) { const n = i++; setHere(h => [...h, n]); } }, 1050);
    return () => clearInterval(next);
  }, [on, play]);
  const n = CAME.filter(t => here.includes(t.from)).length;
  return (
    <figure className="min-w-0">
      <svg viewBox={BOARD_BOX} role="img" aria-label={say("A chessboard where trades from six places stand together, each place in its own color.")} className="habit-board block h-auto w-full overflow-visible">
        {drawn && <BareBoard />}
        {drawn && CAME.map((t, i) => {
          const [x, y] = at(i % 8, i >> 3), landed = on && here.includes(t.from);
          return <g key={i} className={`ac-trade ac-${t.from}`} data-away={!landed || undefined} style={{ transitionDelay: `${(i % 8 + (i >> 3)) * 28}ms` }}><Block x={x} y={y + 21} a={24} h={t.h} tone="gold" /></g>;
        })}
      </svg>
      <Under>
        <div role="group" aria-label={say("Press a place to bring its trades.")} className="flex flex-wrap justify-center gap-2">
          {PLACES.map((name, i) => <Chip key={name} on={here.includes(i)} onClick={() => setHere(h => h.includes(i) ? h.filter(x => x !== i) : [...h, i])}><span aria-hidden className={`ac-dot ac-${i}`} />{name}</Chip>)}
        </div>
        <Told><b className="text-white">{say("Example trades on your board: {n}", { n })}.</b> {say("Press a place to bring its trades.")}</Told>
      </Under>
    </figure>
  );
}

/* ── THE REVIEW ── the week's market as a landscape. Your rook walks over it, and every trade gets its mark. */
export const WEEK: [Mark, string, string, string][] = [
  ["!", "Followed the plan", "Good move", "Calm. You waited for your price and kept to your limit."],
  ["??", "Bought the top in excitement", "Blunder", "Excitement. The price had just jumped, and you jumped after it."],
  ["??", "Doubled the size after a loss", "Blunder", "Revenge. You wanted the money back at once."],
  ["?", "Sold the bottom in fear", "Lesson", "Fear. Your plan still had room, and you left early."],
  ["!!", "Waited, then kept the plan", "Best move", "Patience. The same feeling came back, and you let it pass."],
];
/** The column of the board where each of them was made, and how high the price stood in every column. */
const MADE = [0, 3, 4, 5, 7], PRICE = [22, 40, 72, 96, 58, 8, 34, 68];
const WALK = 4;
export const MARK_MOOD: Record<Mark, string> = { "!": "#2f8fb8", "??": "#c9404c", "?": "#f0682c", "!!": "#1f9a7c" };
const priceAt = (c: number) => { const i = clamp(Math.floor(c), 0, 6), k = c - i; return PRICE[i] + (PRICE[i + 1] - PRICE[i]) * k * k * (3 - 2 * k); };

export function MarketWalk({ on, play, onMood }: FigureProps) {
  const [move, setMove] = useState(0), [mark, what, verdict, why] = WEEK[move];
  useEffect(() => { if (on) onMood(MARK_MOOD[mark]); }, [on, mark, onMood]);
  useEffect(() => {
    if (!on || !play) return;
    setMove(0);
    const next = setInterval(() => setMove(m => (m + 1) % WEEK.length), 2500);
    return () => clearInterval(next);
  }, [on, play]);
  const spot = useRef({ c: 0, rise: 0 });
  useEffect(() => { if (!on) spot.current.rise = 0; }, [on]);
  const draw: Draw = (ctx, _, __, t, step) => {
    const q = spot.current;
    q.c += (MADE[move] - q.c) * (1 - Math.exp(-step * 4.5)); q.rise += (1 - q.rise) * (1 - Math.exp(-step * 3.5));
    const land = (c: number, r: number) => (priceAt(c) + Math.sin(r * 1.1 + c * 0.7 + (step < 1 ? t * 0.9 : 0)) * 5 * Math.min(Math.abs(r - WALK), 1)) * q.rise;
    for (const [c, r] of SEA) {
      const [x, y] = at(c, r), h = land(c, r), stop = r === WALK ? MADE.indexOf(c) : -1, near = clamp(1 - Math.abs(c - q.c), 0, 1);
      const face = mix((c + r) % 2 ? DARK_SQUARE : LIGHT_SQUARE, [255, 255, 255], h / 900);
      paintBlock(ctx, x, y - 10 - h, 32 + h, stop >= 0 ? mix(face, rgb(MARK[WEEK[stop][0]][0]), 0.35 + near * 0.65) : face);
    }
    const foot = (c: number) => { const [x, y] = at(c, WALK); return [x, y + 21 - 10 - priceAt(c) * q.rise] as const; }, [x, y] = foot(q.c);
    paintRook(ctx, x, y);
    WEEK.forEach(([m], i) => {
      const mine = i === move, [bx, by] = foot(MADE[i]), big = mine ? 25 : 16, up = mine ? 147 : 30, [fill, ink] = MARK[m];
      if (!mine && Math.abs(MADE[i] - q.c) < 0.8) return;
      ctx.fillStyle = fill; ctx.strokeStyle = "#fff"; ctx.lineWidth = big / 7; ctx.beginPath(); ctx.arc(bx, by - up, big, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ink; ctx.font = `700 ${big * 1.12}px "Open Sans", sans-serif`; ctx.textAlign = "center"; ctx.fillText(m, bx, by - up + big * 0.38);
    });
  };
  return (
    <figure className="min-w-0">
      <LiveCanvas on={on} box={[WIDE, HIGH]} draw={draw} dir="ltr" role="img" aria-label={say("A week of the market as a landscape on a chessboard. Your rook walks over it, and each trade carries a mark.")} className="habit-board block w-full cursor-pointer touch-pan-y" style={{ aspectRatio: `${WIDE} / ${HIGH}` }}
        onClick={e => { const b = e.currentTarget.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * WIDE, far = MADE.map(c => Math.abs(at(c, WALK)[0] - x)); setMove(far.indexOf(Math.min(...far))); }} />
      <Under>
        <div dir="ltr" role="group" aria-label={say("Press a mark to see the move.")} className="flex justify-center gap-2">
          {WEEK.map(([m, name], i) => <button key={name} type="button" aria-label={say(name)} aria-pressed={i === move} onClick={() => setMove(i)} className={cn("inline-flex h-12 w-12 items-center justify-center rounded-full border-2 transition-[border-color,opacity] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white", i === move ? "border-brand-cream" : "border-transparent opacity-70 hover:opacity-100")}><MoveMark mark={m} /></button>)}
        </div>
        <Told><b className="text-white">{say(what)}. {say(verdict)}.</b> {say(why)}</Told>
      </Under>
    </figure>
  );
}

/* ── THE HOURS ── a sundial: 24 towers around a rook, whose shadow is the hand. */
const HOURS = [-160, -120, -70, 0, 0, 0, 20, 45, 90, 160, 210, 140, 60, 40, 85, 130, 110, 45, -20, 35, -60, -95, -150, -230];
const SKY: [number, string][] = [[0, "#3a3f9e"], [4, "#4a4aa8"], [6, "#d9786a"], [9, "#4a90d9"], [14, "#3f93c4"], [17, "#e0a24a"], [19, "#d8684f"], [21, "#6a4fb5"], [24, "#3a3f9e"]];
const skyAt = (h: number) => { const i = SKY.findIndex(([x]) => x > h), [a, from] = SKY[i - 1], [b, to] = SKY[i]; return hex(mix(rgb(from), rgb(to), (h - a) / (b - a))); };
const CX = WIDE / 2, CY = 296, RING = 262;
/** Where an hour stands, `far` from the middle: midnight at the back, noon in front. */
const onDial = (hour: number, far: number) => { const a = hour / 24 * 2 * Math.PI; return [CX + Math.sin(a) * far, CY - Math.cos(a) * far / 2] as const; };
const DIAL_ORDER = HOURS.map((_, h) => h).sort((a, b) => onDial(a, 1)[1] - onDial(b, 1)[1]);
const clockAt = (h: number) => `${String(h).padStart(2, "0")}:00`;

const DialTowers = memo(function DialTowers({ hour, up, front }: { hour: number; up: boolean; front: boolean }) {
  return DIAL_ORDER.filter(h => onDial(h, 1)[1] > CY === front).map(h => {
    const [x, y] = onDial(h, RING), v = HOURS[h];
    return <g key={h}><Block x={x} y={y} a={h === hour ? 24 : 16} h={up ? 5 + Math.abs(v) / 230 * 104 : 1} turn={h / 2} tone={v < 0 ? "down" : v > 0 ? "up" : "gold"} />{h === hour && <text x={x} y={y - (up ? 5 + Math.abs(v) / 230 * 104 : 1) - 24} textAnchor="middle" className="fill-white text-[26px] font-bold tabular-nums">{clockAt(h)}</text>}</g>;
  });
});

export function HoursDial({ on, play, drawn, onMood }: FigureProps) {
  const [hour, setHour] = useState(9), svg = useRef<SVGSVGElement>(null), held = useRef(false);
  useEffect(() => {
    if (!on || !play) return;
    setHour(8);
    const next = setInterval(() => setHour(h => (h + 1) % 24), 620);
    return () => clearInterval(next);
  }, [on, play]);
  const glide = useGlide(hour, 7, 24), real = ((glide % 24) + 24) % 24;
  useEffect(() => { if (on) onMood(skyAt(real)); }, [on, real, onMood]);

  const reach = (e: PointerEvent) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    setHour(Math.round(((Math.atan2(p.x - CX, (CY - p.y) * 2) / (2 * Math.PI)) * 24 + 24) % 24) % 24);
  };
  const a = real / 24 * 2 * Math.PI, gx = Math.sin(a), gy = -Math.cos(a), day = clamp((Math.cos((real - 12.5) / 24 * 2 * Math.PI) + 0.35) * 1.4, 0, 1);
  const [lx, ly] = onDial(real + 12, 318), light = { x: lx, y: ly - 46 };
  const k = 5.2, long = 1.62, v = HOURS[hour];
  const line = hour >= 5 && hour < 12 ? say("A fresh mind sees the board clearly.") : hour >= 12 && hour < 18 ? say("Steady, and close to your plan.") : hour >= 18 && hour < 22 ? say("A long day. Time to slow down.") : say("Tired trades. Sleep is the better move.");
  return (
    <figure className="min-w-0">
      <svg ref={svg} viewBox={BOARD_BOX} direction="ltr" role="img" aria-label={say("A clock of 24 towers, one for each hour of the day. Green towers are gains, red towers are losses.")} className="habit-board block h-auto w-full cursor-grab overflow-visible touch-pan-y select-none active:cursor-grabbing"
        onPointerDown={e => { held.current = true; e.currentTarget.setPointerCapture(e.pointerId); reach(e); }} onPointerMove={e => { if (held.current) reach(e); }} onPointerUp={() => { held.current = false; }} onPointerCancel={() => { held.current = false; }}>
        <defs>
          <radialGradient id="hd-disc" cx="50%" cy="42%" r="62%"><stop offset="0" stopColor="#4c6dae" /><stop offset="1" stopColor="#22396b" /></radialGradient>
          <radialGradient id="hd-sun"><stop offset="0" stopColor="#fff6dc" /><stop offset="1" stopColor="#f2c25a" /></radialGradient>
          <mask id="hd-moon"><circle r="22" fill="#fff" /><circle cx="10" cy="-7" r="18" fill="#000" /></mask>
        </defs>
        <path d={`M${CX - 300} ${CY}a300 150 0 0 0 600 0v16a300 150 0 0 1 -600 0z`} className="hb-slab" />
        <ellipse cx={CX} cy={CY} rx="300" ry="150" fill="url(#hd-disc)" /><ellipse cx={CX} cy={CY} rx="300" ry="150" className="hb-rim" />
        <ellipse cx={CX} cy={CY} rx="222" ry="111" fill="none" stroke="#fff" strokeOpacity=".16" />
        {[0, 6, 12, 18].map(h => { const [x, y] = onDial(h, 176); return Math.min(Math.abs(h - hour), 24 - Math.abs(h - hour)) > 3 && <text key={h} x={x} y={y + (h === 12 ? -12 : 8)} textAnchor="middle" className="fill-white/75 text-[22px] font-bold tabular-nums">{h}</text>; })}
        {drawn && <DialTowers hour={hour} up={on} front={false} />}
        <path d={ROOK} fill="#050a18" opacity={0.3 + day * 0.32} transform={`matrix(${-gy * k} ${gx * k / 2} ${-gx * k * long} ${-gy * k * long / 2} ${CX + gy * k * 16 + gx * k * long * 26.45} ${CY - gx * k * 8 + gy * k * long * 13.225})`} />
        {ly < CY && <Light {...light} day={day} />}
        {/* The light walks round it: over the rook lit from the left lies the same rook lit from the right. */}
        <Rook bare x={CX} y={CY} width={82} /><g transform={`matrix(-1 0 0 1 ${2 * CX} 0)`} opacity={clamp(0.5 + (lx - CX) / 360, 0, 1)}><Rook bare x={CX} y={CY} width={82} /></g>
        {drawn && <DialTowers hour={hour} up={on} front />}
        {ly >= CY && <Light {...light} day={day} />}
      </svg>
      <Under>
        <div dir="ltr" className="mx-auto flex max-w-lg items-center gap-4">
          <bdi className="w-16 font-name text-2xl font-bold tabular-nums">{clockAt(hour)}</bdi>
          <Slider label={say("Hour of the day")} valueText={clockAt(hour)} className={SLIDE} min={0} max={23} step={1} value={[hour]} onValueChange={([h]) => setHour(h)} />
          <span className="w-16 text-end text-lg">{v ? <Money n={v} /> : "–"}</span>
        </div>
        <Told><b className="text-white">{line}</b> {say("An example day. Turn the shadow to any hour.")}</Told>
      </Under>
    </figure>
  );
}
const Light = ({ x, y, day }: { x: number; y: number; day: number }) => (
  <g transform={`translate(${x} ${y})`} className="pointer-events-none">
    <g opacity={day}><circle r="52" fill="#f2c25a" opacity=".16" /><circle r="36" fill="#f2c25a" opacity=".22" /><circle r="23" fill="url(#hd-sun)" /></g>
    <g opacity={1 - day}><circle r="22" fill="#f1ede3" mask="url(#hd-moon)" /></g>
  </g>
);

/* ── THE CALM ── the market heaves like a sea of squares; your rook decides how much of it reaches you. */
const swell = (c: number, r: number, t: number) => Math.sin(c * 0.9 + t * 1.9) * 20 + Math.sin(r * 1.15 - t * 1.35 + c * 0.35) * 18 + Math.sin((c + r) * 0.62 + t * 2.7) * 12;
const UP = rgb("#5fe0ab"), DOWN = rgb("#f07a6e"), GOLD = rgb("#e0c485");
const SEA = Array.from({ length: 64 }, (_, i) => [i % 8, i >> 3] as const).sort((a, b) => a[0] + a[1] - b[0] - b[1]);
/** The sea stands higher than the still boards, so its lowest squares have room. */
const LIFT = -36, DEPTH = 58;

export function CalmSea({ on, play, onMood }: FigureProps) {
  const [calm, setCalm] = useState(0.15), [auto, setAuto] = useState(false), [home, setHome] = useState<[number, number]>([4, 4]);
  useEffect(() => {
    if (!on || !play) return;
    setAuto(true); setCalm(0); setHome([4, 4]);
    const settle = setTimeout(() => setCalm(1), 2400);
    return () => { clearTimeout(settle); setAuto(false); };
  }, [on, play]);
  const now = useGlide(calm, auto ? 0.75 : 9);
  useEffect(() => { if (on) onMood(hex(mix(rgb("#cc3f4a"), rgb("#2f9fb0"), now))); }, [on, now, onMood]);
  const rook = useRef({ c: 4, r: 4, tilt: 0 }), finger = useRef<[number, number] | null>(null);
  const square = (e: MouseEvent<HTMLCanvasElement>): [number, number] => {
    const b = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width * WIDE - at(0, 0)[0]) / 42, y = ((e.clientY - b.top) / b.height * HIGH - LIFT - at(0, 0)[1]) / 21;
    return [(x + y) / 2 - 0.5, (y - x) / 2 - 0.5];
  };
  const draw: Draw = (ctx, _, __, t, step) => {
    const q = rook.current, k = 1 - Math.exp(-step * 7);
    // As in chess it goes along one line, then along the other.
    if (Math.abs(home[0] - q.c) > 0.02) q.c += (home[0] - q.c) * k; else { q.c = home[0]; q.r += (home[1] - q.r) * k; }
    const high = (c: number, r: number) => {
      const near = clamp(1.25 - Math.hypot(c - q.c, r - q.r) / (1.5 + now * 3.1), 0, 1), f = finger.current;
      return swell(c, r, t) * (1 - now * near * near * (3 - 2 * near)) * (1 - now * 0.25) + (f ? 26 * Math.exp(-((c - f[0]) ** 2 + (r - f[1]) ** 2) / 1.6) : 0);
    };
    for (const [c, r] of SEA) {
      const [x, y0] = at(c, r), h = high(c, r), y = y0 + LIFT - h, strong = clamp(Math.abs(h) / 34, 0, 1) ** 1.3 * 0.95;
      const mine = clamp(1 - Math.hypot(c - q.c, r - q.r) * 1.6, 0, 1) * now;
      const face = mix(mix((c + r) % 2 ? DARK_SQUARE : LIGHT_SQUARE, h > 0 ? UP : DOWN, strong), GOLD, mine);
      paintBlock(ctx, x, y, Math.max(DEPTH + h, 0), face);
      if (c === Math.round(q.c) && r === Math.round(q.r)) {
        const [rx, ry] = at(q.c, q.r), lean = (high(q.c - 1, q.r + 1) - high(q.c + 1, q.r - 1)) / 90;
        q.tilt += (lean - q.tilt) * k;
        paintRook(ctx, rx, ry + 21 + LIFT - high(q.c, q.r), q.tilt);
      }
    }
  };
  const pct = Math.round(calm * 100);
  return (
    <figure className="min-w-0">
      <LiveCanvas on={on} box={[WIDE, HIGH]} draw={draw} role="img" aria-label={say("A chessboard that moves like the sea, with your rook on it. The calmer you are, the steadier it stands.")} className="habit-board block w-full cursor-pointer touch-pan-y" style={{ aspectRatio: `${WIDE} / ${HIGH}` }}
        onPointerMove={e => { finger.current = square(e); }} onPointerLeave={() => { finger.current = null; }} onPointerCancel={() => { finger.current = null; }}
        onClick={e => { const [c, r] = square(e); setHome([clamp(Math.round(c), 0, 7), clamp(Math.round(r), 0, 7)]); }} />
      <Under>
        <div dir="ltr" className="mx-auto flex max-w-lg items-center gap-4 text-sm font-semibold">
          <span className="w-16 text-end">{say("Storm")}</span>
          <Slider label={say("Your calm")} valueText={`${pct}%`} className={SLIDE} min={0} max={100} step={1} value={[pct]} onValueChange={([v]) => { setAuto(false); setCalm(v / 100); }} />
          <span className="w-16">{say("Calm")}</span>
        </div>
        <Told><b className="text-white">{calm < 0.34 ? say("Every swing carries you along.") : calm < 0.72 ? say("You feel the swing, and you keep your place.") : say("The market swings. You stand.")}</b> {say("Slide to calm, or press a square to move your rook.")}</Told>
      </Under>
    </figure>
  );
}

/* ── THE COSTS ── the money that came in as one tower. Lift off what it cost, and see what stays. */
const COSTS = [
  { name: "Losing trades", n: 420, x: 134, y: 262, look: "" },
  { name: "Fees", n: 110, x: 554, y: 262, look: "ct-fees" },
  { name: "Funding", n: 55, x: 226, y: 358, look: "ct-funding" },
  { name: "Your own costs", n: 35, x: 462, y: 358, look: "ct-own" },
] as const;
const WON = 1000, KEPT = WON - COSTS.reduce((s, c) => s + c.n, 0), tall = (n: number) => 10 + n * 0.145, STAND = 282, WIDTH = 58;

export function CostTower({ on, play, drawn, onMood }: FigureProps) {
  const [off, setOff] = useState<number[]>([]);
  useEffect(() => { if (on) onMood(hex(mix(rgb("#7d4cc4"), rgb("#1f9a7c"), off.length / COSTS.length))); }, [on, off, onMood]);
  useEffect(() => {
    if (!on || !play) return;
    let i = 0; setOff([]);
    const next = setInterval(() => { if (i < COSTS.length) { const n = i++; setOff(o => [...o, n]); } }, 1500);
    return () => clearInterval(next);
  }, [on, play]);
  const press = (i: number) => setOff(o => o.includes(i) ? o.filter(x => x !== i) : [...o, i]);
  const left = WON - off.reduce((s, i) => s + COSTS[i].n, 0), all = off.length === COSTS.length;
  // Each piece rests on those below it that are still there.
  let ground = tall(KEPT);
  const pieces = COSTS.map((c, i) => {
    const gone = off.includes(i), base = ground;
    if (!gone) ground += tall(c.n);
    return { ...c, i, gone, dx: gone ? c.x - CX : 0, dy: gone ? c.y - STAND : -base };
  });
  return (
    <figure className="min-w-0">
      <svg viewBox={BOARD_BOX} direction="ltr" role="img" aria-label={say("A tower of money on a chessboard. Each cost can be lifted off, and what stays is yours.")} className="habit-board block h-auto w-full overflow-visible">
        {drawn && <BareBoard gold={all ? [27, 28, 35, 36] : []} />}
        <Block x={CX} y={STAND} a={WIDTH} h={on ? tall(KEPT) : 1} tone="gold" />
        {pieces.map(p => (
          <g key={p.name} className={cn("ct-across", p.look)} style={{ transform: `translateX(${p.dx}px)` }}><g className="ct-down" style={{ transform: `translateY(${on ? p.dy : -2}px)`, transitionDelay: p.gone ? undefined : "80ms" }}>
            <Block x={CX} y={STAND} a={WIDTH} h={on ? tall(p.n) : 1} tone="down" onClick={() => press(p.i)} />
            <text x={CX} y={STAND - tall(p.n) - 38} textAnchor="middle" className="pointer-events-none fill-white text-[25px] font-bold transition-opacity duration-300" opacity={p.gone ? 1 : 0}>−$ {p.n}</text>
          </g></g>
        ))}
        <g className="ct-down" style={{ transform: `translateY(${-(on ? ground : 0)}px)` }}>
          <text x={CX} y={STAND - 46} textAnchor="middle" className={cn("font-name text-[58px] font-bold transition-[fill] duration-500", all ? "fill-[#efdfba]" : "fill-white")}>$ {left.toLocaleString("en")}</text>
        </g>
      </svg>
      <Under>
        <div role="group" aria-label={say("Press a cost to lift it off.")} className="flex flex-wrap justify-center gap-2">
          {COSTS.map((c, i) => <Chip key={c.name} on={off.includes(i)} onClick={() => press(i)}>{off.includes(i) && <Check aria-hidden />}{say(c.name)}</Chip>)}
        </div>
        <Told>
          {all ? <><b className="text-white">{say("This is what stays with you.")}</b> <button type="button" onClick={() => setOff([])} className="inline-flex min-h-11 items-center gap-1.5 rounded px-1 font-semibold text-white underline underline-offset-4 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><RotateCcw className="h-4 w-4" aria-hidden />{say("Put it back")}</button></>
            : <><b className="text-white">{say("The good trades of this example month.")}</b> {say("Press a cost to lift it off.")}</>}
        </Told>
      </Under>
    </figure>
  );
}

/* ── THE TRADER ── a cloud of small trades that gathers into a shape. It turns under the finger. */
type Dot = [number, number, number];
const N = 1700, ringed = (radius: (y: number) => number, from: number, to: number, keep: (y: number, a: number) => boolean = () => true): Dot[] => {
  const dots: Dot[] = [];
  for (let y = from; y <= to; y += 8.4) {
    const r = radius(y), n = Math.max(1, Math.round(2 * Math.PI * r / 10.4));
    for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; if (keep(y, a)) dots.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  }
  return dots;
};
const between = (y: number, points: [number, number][]) => { const i = clamp(points.findIndex(([p]) => p >= y), 1, points.length - 1), [a, u] = points[i - 1], [b, v] = points[i]; return u + (v - u) * clamp((y - a) / (b - a), 0, 1); };
/** A flat shape inside `edge`, four dots thick. */
const cut = (edge: [number, number][]): Dot[] => {
  const inside = (x: number, y: number) => edge.reduce((is, [x1, y1], i) => { const [x2, y2] = edge[(i + 1) % edge.length]; return y1 > y !== y2 > y && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1 ? !is : is; }, false), dots: Dot[] = [];
  for (let x = -156; x < 160; x += 9) for (let y = -152; y < 154; y += 9) if (inside(x, y)) for (const z of [-26, -9, 9, 26]) dots.push([x, y, z]);
  return dots;
};
/** Up is minus. Each shape is about 300 high. */
const SHAPES: Record<string, () => Dot[]> = {
  you: () => [...ringed(y => y < -86 ? 88 : y < -62 ? 88 - (y + 86) * 1.3 : y < 92 ? between(y, [[-62, 54], [10, 56], [60, 74], [92, 84]]) : 112, -150, 150, (y, a) => y > -116 || Math.sin(a * 5) > -0.15), ...[20, 40, 60, 76].flatMap(r => ringed(() => r, -112, -112)), ...[90, 100].flatMap(r => ringed(() => r, 96, 96))],
  patience: () => [...ringed(y => between(Math.abs(y), [[0, 7], [22, 14], [80, 74], [122, 82]]), -122, 122), ...ringed(() => 98, -146, -128), ...ringed(() => 98, 128, 146), ...ringed(y => between(y, [[56, 4], [112, 62]]), 60, 112)],
  hurry: () => cut([[28, -150], [-78, 18], [-8, 18], [-30, 150], [84, -34], [12, -34], [64, -150]]),
  best: () => cut(Array.from({ length: 10 }, (_, i) => { const a = i / 10 * 2 * Math.PI, r = i % 2 ? 66 : 152; return [Math.sin(a) * r, -Math.cos(a) * r + 8] as [number, number]; })),
};
/** The same number of dots for every shape, in an order of its own, so they swarm across. */
const even = (dots: Dot[], seed: number) => { let s = seed; const chance = () => (s = s * 16807 % 2147483647) / 2147483647; const mixed = [...dots].sort(() => chance() - 0.5); return Array.from({ length: N }, (_, i) => mixed[i % mixed.length]); };
const TRAITS = [
  { id: "you", icon: UserRound, flat: false, name: "You", says: "Alone they look like noise. Together they draw you.", mood: "#4a5fd6", ink: "#f1ede3" },
  { id: "patience", icon: Hourglass, flat: false, name: "Patience", says: "The trades you waited for.", mood: "#2f9fb0", ink: "#a9e4ee" },
  { id: "hurry", icon: Zap, flat: true, name: "Hurry", says: "The trades you jumped into.", mood: "#b8479a", ink: "#ffc2ea" },
  { id: "best", icon: Star, flat: true, name: "Best days", says: "The days you were at your best.", mood: "#f0682c", ink: "#ffe19a" },
] as const;

export function TraderCloud({ on, play, drawn, onMood }: FigureProps) {
  const [trait, setTrait] = useState(0), { id, says, mood, ink, flat } = TRAITS[trait];
  useEffect(() => { if (on) onMood(mood); }, [on, mood, onMood]);
  useEffect(() => {
    if (!on || !play) return;
    setTrait(0);
    const next = setInterval(() => setTrait(t => (t + 1) % TRAITS.length), 3300);
    return () => clearInterval(next);
  }, [on, play]);
  const shapes = useMemo(() => drawn ? Object.fromEntries(TRAITS.map(({ id }, i) => [id, even(SHAPES[id](), 11 + i)])) : {}, [drawn]);
  const q = useRef({ dots: null as Float32Array | null, turn: 0.5, spin: 0.5, held: null as number | null, finger: null as [number, number] | null, color: rgb("#f1ede3"), blow: 0 });
  // It arrives as a storm of loose trades.
  useEffect(() => { if (!on) q.current.dots = null; }, [on]);
  const where = (e: PointerEvent<HTMLCanvasElement>): [number, number] => { const b = e.currentTarget.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * WIDE, (e.clientY - b.top) / b.height * HIGH]; };
  const draw: Draw = (ctx, _, __, t, step) => {
    const s = q.current, goal = shapes[id];
    if (!s.dots) { s.dots = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const a = Math.random() * 7, r = 180 + Math.random() * 190; s.dots.set([Math.cos(a) * r, (Math.random() - 0.5) * 420, Math.sin(a) * r], i * 3); } }
    if (s.held === null) { s.spin += (0.5 - s.spin) * (1 - Math.exp(-step * 1.5)); if (step < 1) s.turn += s.spin * step; }
    s.color = mix(s.color, rgb(ink), 1 - Math.exp(-step * 3)); s.blow *= Math.exp(-step * 2.2);
    // The bolt and the star are flat: they sway, so their edge never faces the visitor.
    const angle = flat ? Math.sin(s.turn) * 0.75 : s.turn, cos = Math.cos(angle), sin = Math.sin(angle), cx = CX, cy = 236;
    ctx.fillStyle = "rgb(5 10 24 / .38)"; ctx.beginPath(); ctx.ellipse(cx, 420, 170, 34, 0, 0, 7); ctx.fill();
    const seen: [number, number, number, number][] = [];
    for (let i = 0; i < N; i++) {
      const j = i * 3, [gx, gy, gz] = goal[i], k = 1 - Math.exp(-step * (2.4 + (i % 7) * 0.45)) , d = s.dots;
      d[j] += (gx * (1 + s.blow) - d[j]) * k; d[j + 1] += (gy * (1 + s.blow * 0.6) - d[j + 1]) * k; d[j + 2] += (gz * (1 + s.blow) - d[j + 2]) * k;
      const z = d[j + 2] * cos - d[j] * sin, deep = 760 / (760 + z);
      let x = cx + (d[j] * cos + d[j + 2] * sin) * deep, y = cy + (d[j + 1] - z * 0.16 + (step < 1 ? Math.sin(t * 1.3 + i) * 1.2 : 0)) * deep;
      if (s.finger) { const fx = x - s.finger[0], fy = y - s.finger[1], far = Math.hypot(fx, fy) || 1; if (far < 74) { const push = (74 - far) * 0.72; x += fx / far * push; y += fy / far * push; } }
      seen.push([z, x, y, i]);
    }
    seen.sort((a, b) => b[0] - a[0]);
    const shades = [s.color, UP, DOWN].map(tone => Array.from({ length: 17 }, (_, k) => css(mix(tone, [13, 26, 60], k / 16))));
    for (const [z, x, y, i] of seen) {
      const front = clamp((110 - z) / 200, 0, 1), size = 4.6 + front * 2.6, tone = i % 11 === 0 ? 1 : i % 17 === 0 ? 2 : 0;
      // Lit from the start of the page: the far side stays dark.
      ctx.fillStyle = shades[tone][Math.round((clamp(0.1 + (x - cx) / 240, 0, 0.62) * front + (1 - front) * 0.75) * 16)];
      ctx.globalAlpha = 0.25 + front * 0.75;
      ctx.beginPath(); ctx.moveTo(x, y - size * 0.62); ctx.lineTo(x + size * 0.8, y); ctx.lineTo(x, y + size * 0.62); ctx.lineTo(x - size * 0.8, y); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  return (
    <figure className="min-w-0">
      <LiveCanvas on={on} box={[WIDE, HIGH]} draw={draw} role="img" aria-label={say("A cloud of small example trades that gathers into a rook, an hourglass, a bolt and a star.")} className="habit-board block w-full cursor-grab touch-pan-y select-none active:cursor-grabbing" style={{ aspectRatio: `${WIDE} / ${HIGH}` }}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); q.current.held = where(e)[0]; q.current.blow = 0.9; }}
        onPointerMove={e => { const s = q.current, p = where(e); if (s.held !== null) { const by = (p[0] - s.held) * 0.011; s.turn += by; s.spin = clamp(by * 40, -6, 6); s.held = p[0]; } s.finger = p; }}
        onPointerUp={e => { q.current.held = null; if (e.pointerType !== "mouse") q.current.finger = null; }} onPointerCancel={() => { q.current.held = null; q.current.finger = null; }} onPointerLeave={() => { if (q.current.held === null) q.current.finger = null; }} />
      <Under>
        <div role="group" aria-label={say("What your trades can show")} className="flex flex-wrap justify-center gap-2">
          {TRAITS.map(({ id, icon: Icon, name }, i) => <Chip key={id} on={i === trait} onClick={() => setTrait(i)}><Icon aria-hidden />{say(name)}</Chip>)}
        </div>
        <Told><b className="text-white">{say(says)}</b> {say("Touch it, and turn it.")}</Told>
      </Under>
    </figure>
  );
}
