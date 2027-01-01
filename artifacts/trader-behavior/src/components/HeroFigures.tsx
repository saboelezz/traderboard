import { memo, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { CalendarDays, Dna, Hourglass, Star, Zap } from "lucide-react";
import { LIFT, TRADES } from "@/components/FeelingSea";
import { Chip, Chips, clamp, CX, DEEP, DOWN, GOLD, HIGH, PLACES, Told, total, Under, UP, WIDE, type FigureProps } from "@/components/FigureParts";
import { at, BareBoard, Block, BOARD_BOX, Money } from "@/components/HabitBoard";
import { css, hex, LiveCanvas, mix, rgb, type Draw } from "@/components/HeroLight";
import { Rook, ROOK } from "@/components/Logo";
import { Slider } from "@/components/ui/slider";
import { noMotion } from "@/lib/motion";
import { MARK, MARK_MOOD, WEEK } from "@/lib/moves";
import { say, when } from "@/lib/say";
import { cn } from "@/lib/utils";

/** The living figures that follow the first one (FeelingSea.tsx) on the landing page: the numbers, the DNA, the accounts and the hours. They are a file of their own, which comes while the first one plays (Hero.tsx). The trades in them are invented, and every amount is added up from them. */

/* ── THE ACCOUNTS ── trades from everywhere fall onto one board. */
/** Which place each of the 64 trades came from, mixed as they are in a real month, and how high it stands. */
const CAME = Array.from({ length: 64 }, (_, i) => ({ from: Math.floor(Math.abs(Math.sin(i * 12.99 + 4) * 437.58) % 1 * 6), h: 16 + (i * 37 % 11) * 5.4 }));
const PLACE_MOOD = ["#3f6fc4", "#3b7fc9", "#3a8fc4", "#389cba", "#36a3ac", "#34a89e"];
export function AccountsBoard({ on, live, play, onMood }: FigureProps) {
  const [here, setHere] = useState<number[]>([0, 5]);
  useEffect(() => { if (on) onMood(here.length ? PLACE_MOOD[here.length - 1] : "#4a4f8c"); }, [on, here, onMood]);
  useEffect(() => {
    if (!on || !play) return;
    let i = 0; setHere([]);
    const next = setInterval(() => { if (i < PLACES.length) { const n = i++; setHere(h => [...h, n]); } }, 1200);
    return () => clearInterval(next);
  }, [on, play]);
  const n = CAME.filter(t => here.includes(t.from)).length;
  return (
    <figure className="min-w-0">
      <svg viewBox={BOARD_BOX} role="img" aria-label={say("A chessboard where trades from six places stand together, each place in its own color.")} className="habit-board block h-auto w-full overflow-visible">
        <BareBoard />
        {CAME.map((t, i) => {
          const [x, y] = at(i % 8, i >> 3), landed = live && here.includes(t.from);
          return <g key={i} className={`ac-trade ac-${t.from}`} data-away={!landed || undefined} style={{ transitionDelay: `${(i % 8 + (i >> 3)) * 28}ms` }}><Block x={x} y={y + 21} a={24} h={t.h} tone="gold" /></g>;
        })}
      </svg>
      <Under>
        <Chips label={say("Press a place to bring its trades.")}>
          {PLACES.map((name, i) => <Chip key={name} on={here.includes(i)} onClick={() => setHere(h => h.includes(i) ? h.filter(x => x !== i) : [...h, i])}><span aria-hidden className={`ac-dot ac-${i}`} />{name}</Chip>)}
        </Chips>
        <Told><b className="text-white">{say("Example trades on your board: {n}", { n })}.</b> {say("Press a place to bring its trades.")}</Told>
      </Under>
    </figure>
  );
}

/* ── THE NUMBERS ── an example month. First the cards of the dashboard, filled day by day. Then the card of the month opens: its days are the calendar, and the same tiles stand as the weekdays and as the balance from day to day. A day with a mark opens its line of the review. */
/** What stays of each day after all costs, four weeks from Sunday to Saturday. 0 is a day without trades. And the days of the five moves above. */
const DAYS = [0, 60, 145, -50, 80, 40, 0, -35, 45, 90, -130, -190, 55, 0, 0, -40, 70, -85, 110, 65, -45, 0, 85, 120, 210, 65, -30, 50].map(net => ({ net })), MOVED = [2, 10, 11, 17, 24];
const COL = 100 / 7, LINE = 60, GROUND = 95, WEEKDAYS = Array.from({ length: 7 }, (_, d) => DAYS.filter((_, i) => i % 7 === d)), BEST = WEEKDAYS.reduce((a, b) => total(b) > total(a) ? b : a);
const won = (days: typeof DAYS) => days.filter(d => d.net > 0);
/** The small cards beside the month, by how many of its days are over. */
const CARDS: [string, (days: number) => number][] = [["Today", d => total(DAYS.slice(Math.max(d - 1, 0), d))], ["Yesterday", d => total(DAYS.slice(Math.max(d - 2, 0), Math.max(d - 1, 0)))], ["Last 7 days", d => total(DAYS.slice(Math.max(d - 7, 0), d))]];
/** Three signs of our own: as icons from the collection each would be one more file to load. */
const Sign = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const inMonth = (i: number) => [i % 7 * COL + 0.6, Math.floor(i / 7) * 25 + 1.5, COL - 1.2, 22];
/** The four ways to stand, and where each day has its place: from the left, from the top, how wide and how high, in hundredths. */
const VIEWS: { icon: ReactNode; name: string; mood: string; place: (i: number, net: number) => number[] }[] = [
  { icon: <Sign d="M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z" />, name: "Dashboard", mood: "#3a8fc4", place: inMonth },
  { icon: <CalendarDays aria-hidden />, name: "Calendar", mood: "#3f6fc4", place: inMonth },
  // Gains stand on the line, losses hang from it.
  { icon: <Sign d="M5 20v-6M12 20V4M19 20v-9" />, name: "Weekdays", mood: "#7d55cf", place: (i, net) => { const tall = Math.abs(net) * 0.115, before = Math.abs(total(DAYS.filter((d, j) => j < i && j % 7 === i % 7 && d.net * net > 0))) * 0.115; return [i % 7 * COL + 2, net < 0 ? LINE + before : LINE - before - tall, COL - 4, Math.max(tall - 0.7, 0)]; } },
  // Each day begins where the one before ended.
  { icon: <Sign d="M3 17l6-6 4 4 8-9M15 6h6v6" />, name: "Balance", mood: "#1f9a7c", place: (i, net) => [i * 100 / 28 + 0.3, GROUND - Math.max(total(DAYS.slice(0, i)), total(DAYS.slice(0, i + 1))) * 0.12, 100 / 28 - 0.6, Math.max(Math.abs(net) * 0.12, 0.8)] },
];
type Look = readonly [view: number, move: number];
/** What it shows by itself once the month is full, by tenths of a second: a view, and the move whose line is read. */
const TURNS: Record<number, Look> = { 40: [1, -1], 55: [1, 1], 80: [1, 4], 105: [2, -1], 130: [3, -1] };

/** The month in one of its views. */
function Month({ look: [view, move], days, show, away }: { look: Look; days: number; show: (look: Look) => void; away?: boolean }) {
  const done = DAYS.slice(0, days), rtl = document.dir === "rtl", shownAt = (v: number) => ({ opacity: +(view === v) });
  return (
    <div className="nm" data-view={view} data-away={away || undefined} inert={away}>
      <div aria-hidden={view > 0} className="nm-cards">{CARDS.map(([name, of]) => <p key={name}><b>{say(name)}</b><span>{of(days) ? <Money n={of(days)} /> : "–"}</span></p>)}</div>
      <div className="nm-page">
        <b aria-hidden={view > 0} className="nm-head">{say("This month")}</b>
        <dl>
          {([["Result", <Money n={total(done)} />], ["Winning days", <bdi dir="ltr">{won(done).length}/{done.filter(d => d.net).length}</bdi>], ["Best day", <Money n={Math.max(0, ...done.map(d => d.net))} />]] as const).map(([name, n]) => <div key={name}><dt>{say(name)}</dt><dd>{n}</dd></div>)}
        </dl>
        <div aria-hidden className="nm-names">{WEEKDAYS.map((d, i) => <span key={i} className={cn(view === 2 && d === BEST && "text-[#efdfba]")}>{when(new Date(2023, 0, 1 + i), { weekday: "short" })}</span>)}</div>
        <div className="nm-days">
          <span className="nm-line" style={{ top: `${view < 3 ? LINE : GROUND}%` }} />
          {DAYS.map(({ net }, i) => {
            const note = MOVED.indexOf(i), [x, y, w, h] = VIEWS[view].place(i, net);
            const look = { className: "nm-day", "data-net": Math.sign(net), "data-away": (noMotion() && i >= days) || undefined, style: { insetInlineStart: `${view > 2 && rtl ? 100 - x - w : x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, "--k": `${view > 1 ? 100 : 45 + Math.abs(net) / 210 * 55}%`, "--i": i } as CSSProperties };
            const inside = <><small>{i + 1}</small>{net !== 0 && <bdi dir="ltr">{net < 0 && "−"}$&nbsp;{Math.abs(net)}</bdi>}{note >= 0 && <i style={{ background: MARK[WEEK[note][0]][0], color: MARK[WEEK[note][0]][1] }}>{WEEK[note][0]}</i>}</>;
            return note < 0 ? <div key={i} {...look}>{inside}</div> : <button key={i} type="button" aria-label={`${i + 1}: ${say(WEEK[note][1])}`} aria-pressed={note === move} onClick={() => show([view || 1, note])} {...look}>{inside}</button>;
          })}
          {WEEKDAYS.map((d, i) => <b key={i} aria-hidden style={{ ...shownAt(2), insetInlineStart: `${i * COL}%`, width: `${COL}%`, top: `${LINE - total(won(d)) * 0.115 - 9}%` }}><Money n={total(d)} /></b>)}
          <b aria-hidden style={{ ...shownAt(3), right: 0, top: "3%" }}><Money n={total(DAYS)} /></b>
        </div>
      </div>
    </div>
  );
}

export function MonthNumbers({ on, live, play, onMood }: FigureProps) {
  const [days, setDays] = useState(DAYS.length), [look, show] = useState<Look>([0, -1]), [view, move] = look;
  useEffect(() => { if (on) onMood(move < 0 ? VIEWS[view].mood : MARK_MOOD[WEEK[move][0]]); }, [on, view, move, onMood]);
  useEffect(() => {
    if (!on || !play) return;
    let tick = 0; setDays(0); show([0, -1]);
    // The sums count up as soon as the squares have arrived that the days are made of. Without motion the days come one after the other.
    const next = setInterval(() => { tick++; setDays(clamp(noMotion() ? tick : (tick - 9) * 2, 0, DAYS.length)); if (TURNS[tick]) show(TURNS[tick]); }, 100);
    return () => { clearInterval(next); setDays(DAYS.length); };
  }, [on, play]);
  // Once it is out of sight it goes back to its first view.
  useEffect(() => { if (!live) show([0, -1]); }, [live]);
  return (
    <figure className="min-w-0">
      {/* Without motion the days don't travel: all four views stand here, and one fades into the next. */}
      <div role="group" aria-label={say("An example month, every day added up.")} className="grid">
        {noMotion() ? VIEWS.map((_, v) => <Month key={v} look={[v, v === view ? move : -1]} away={v !== view} {...{ days, show }} />) : <Month {...{ look, days, show }} />}
      </div>
      <Under>
        <Chips label={say("What your trades can show")}>
          {VIEWS.map(({ icon, name }, i) => <Chip key={name} on={i === view} onClick={() => show([i, -1])}>{icon}{say(name)}</Chip>)}
        </Chips>
        <Told at={look.join()}>
          {move >= 0 ? <><b className="text-white">{say(WEEK[move][1])}. {say(WEEK[move][2])}.</b> {say(WEEK[move][3])}</>
            : view === 0 ? <><b className="text-white">{say("Your dashboard: each period on its own card.")}</b> {say("An example month, every day added up.")}</>
            : view === 1 ? <><b className="text-white">{say("Your calendar: each day with its result.")}</b> {say("Press a mark to see the move.")}</>
            : view === 2 ? <><b className="text-white">{say("Your best weekday: {day}", { day: when(new Date(2023, 0, 1 + WEEKDAYS.indexOf(BEST)), { weekday: "long" }) })}</b> <Money n={total(BEST)} /></>
            : <><b className="text-white">{say("This is what stays with you.")}</b> {say("Fees and funding are already taken off.")}</>}
        </Told>
      </Under>
    </figure>
  );
}

/* ── THE HOURS ── a sundial: 24 towers around a rook, whose shadow is the hand. */
const HOURS = [-160, -120, -70, 0, 0, 0, 20, 45, 90, 160, 210, 140, 60, 40, 85, 130, 110, 45, -20, 35, -60, -95, -150, -230];
const SKY: [number, string][] = [[0, "#3a3f9e"], [4, "#4a4aa8"], [6, "#d9786a"], [9, "#4a90d9"], [14, "#3f93c4"], [17, "#e0a24a"], [19, "#d8684f"], [21, "#6a4fb5"], [24, "#3a3f9e"]];
const skyAt = (h: number) => { const i = SKY.findIndex(([x]) => x > h), [a, from] = SKY[i - 1], [b, to] = SKY[i]; return hex(mix(rgb(from), rgb(to), (h - a) / (b - a))); };
const CY = 296, RING = 262;
/** Where an hour stands, `far` from the middle: midnight at the back, noon in front. */
const onDial = (hour: number, far: number) => { const a = hour / 24 * 2 * Math.PI; return [CX + Math.sin(a) * far, CY - Math.cos(a) * far / 2] as const; };
const DIAL_ORDER = HOURS.map((_, h) => h).sort((a, b) => onDial(a, 1)[1] - onDial(b, 1)[1]);
const clockAt = (h: number) => `${String(h).padStart(2, "0")}:00`;
const DialTowers = memo(function DialTowers({ hour, up, front }: { hour: number; up: boolean; front: boolean }) {
  return DIAL_ORDER.filter(h => onDial(h, 1)[1] > CY === front).map(h => {
    const [x, y] = onDial(h, RING), v = HOURS[h], tall = up ? 5 + Math.abs(v) / 230 * 104 : 1;
    return <g key={h} className={cn("hd-hour", h === hour && "hd-now")} style={{ transformOrigin: `${x}px ${y}px` }}><Block x={x} y={y} a={16} h={tall} turn={h / 2} tone={v < 0 ? "down" : v > 0 ? "up" : "gold"} /><text x={x} y={y - tall - 24} textAnchor="middle" className="fill-white text-[26px] font-bold tabular-nums">{clockAt(h)}</text></g>;
  });
});

export function HoursDial({ on, live, play, onMood }: FigureProps) {
  // The hand goes round by itself, or to the hour that someone chose.
  const [real, setReal] = useState(9), [aim, setAim] = useState<number | null>(null), hand = useRef(9), svg = useRef<SVGSVGElement>(null), held = useRef(false), hour = Math.round(real) % 24;
  useEffect(() => { if (on && play) { setAim(null); hand.current = 8; } }, [on, play]);
  useEffect(() => {
    if (!live || (aim === null && !play)) return;
    let frame = 0, before = performance.now();
    const quiet = noMotion();
    const tick = (now: number) => {
      const step = Math.min((now - before) / 1000, 0.05); before = now;
      const left = aim === null ? 99 : (aim - hand.current + 36) % 24 - 12, done = Math.abs(left) < 0.01;
      hand.current = done ? aim! : (hand.current + (aim === null ? step * (quiet ? 0.8 : 1.5) : left * (1 - Math.exp(-step * (quiet ? 4 : 7)))) + 24) % 24;
      setReal(hand.current);
      if (!done) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [live, play, aim]);
  useEffect(() => { if (on) onMood(skyAt(real)); }, [on, real, onMood]);

  const reach = (e: PointerEvent) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    setAim(Math.round(((Math.atan2(p.x - CX, (CY - p.y) * 2) / (2 * Math.PI)) * 24 + 24) % 24) % 24);
  };
  const a = real / 24 * 2 * Math.PI, gx = Math.sin(a), gy = -Math.cos(a), day = clamp((Math.cos((real - 12.5) / 24 * 2 * Math.PI) + 0.35) * 1.4, 0, 1);
  const [lx, ly] = onDial(real + 12, 318), light = { x: lx, y: ly - 46 };
  const k = 5.2, long = 1.62, v = HOURS[hour];
  const line = hour >= 5 && hour < 12 ? say("A fresh mind sees the board clearly.") : hour >= 12 && hour < 18 ? say("Steady, and close to your plan.") : hour >= 18 && hour < 22 ? say("A long day. Time to slow down.") : say("Tired trades. Sleep is the better move.");
  return (
    <figure className="min-w-0">
      <svg ref={svg} viewBox={BOARD_BOX} direction="ltr" role="img" aria-label={say("A clock of 24 towers, one for each hour of the day. Green towers are gains, red towers are losses.")} className="habit-board block h-auto w-full cursor-grab overflow-visible touch-pan-y select-none active:cursor-grabbing" style={{ "--hb-wait": ".8s" } as CSSProperties}
        onPointerDown={e => { held.current = true; e.currentTarget.setPointerCapture(e.pointerId); reach(e); }} onPointerMove={e => { if (held.current) reach(e); }} onPointerUp={() => { held.current = false; }} onPointerCancel={() => { held.current = false; }}>
        <defs>
          <radialGradient id="hd-disc" cx="50%" cy="42%" r="62%"><stop offset="0" stopColor="#4c6dae" /><stop offset="1" stopColor="#22396b" /></radialGradient>
          <radialGradient id="hd-sun"><stop offset="0" stopColor="#fff6dc" /><stop offset="1" stopColor="#f2c25a" /></radialGradient>
          <mask id="hd-moon"><circle r="22" fill="#fff" /><circle cx="10" cy="-7" r="18" fill="#000" /></mask>
        </defs>
        <path d={`M${CX - 300} ${CY}a300 150 0 0 0 600 0v16a300 150 0 0 1 -600 0z`} className="hb-slab" />
        <ellipse cx={CX} cy={CY} rx="300" ry="150" fill="url(#hd-disc)" /><ellipse cx={CX} cy={CY} rx="300" ry="150" className="hb-rim" />
        <ellipse cx={CX} cy={CY} rx="222" ry="111" fill="none" stroke="#fff" strokeOpacity=".16" />
        {[0, 6, 12, 18].map(h => { const [x, y] = onDial(h, 176); return <text key={h} x={x} y={y + (h === 12 ? -12 : 8)} textAnchor="middle" opacity={clamp(Math.min(Math.abs(h - real), 24 - Math.abs(h - real)) - 2.5, 0, 0.75)} className="fill-white text-[22px] font-bold tabular-nums">{h}</text>; })}
        <DialTowers hour={hour} up={live} front={false} />
        <path d={ROOK} fill="#050a18" opacity={0.3 + day * 0.32} transform={`matrix(${-gy * k} ${gx * k / 2} ${-gx * k * long} ${-gy * k * long / 2} ${CX + gy * k * 16 + gx * k * long * 26.45} ${CY - gx * k * 8 + gy * k * long * 13.225})`} />
        {ly < CY && <Light {...light} day={day} />}
        {/* The light walks round it: over the rook lit from the left lies the same rook lit from the right. */}
        <Rook bare x={CX} y={CY} width={82} /><g transform={`matrix(-1 0 0 1 ${2 * CX} 0)`} opacity={clamp(0.5 + (lx - CX) / 360, 0, 1)}><Rook bare x={CX} y={CY} width={82} /></g>
        <DialTowers hour={hour} up={live} front />
        {ly >= CY && <Light {...light} day={day} />}
      </svg>
      <Under>
        <div dir="ltr" className="mx-auto flex max-w-lg items-center gap-4">
          <bdi className="min-w-16 whitespace-nowrap font-name text-2xl font-bold tabular-nums">{clockAt(hour)}</bdi>
          <Slider label={say("Hour of the day")} valueText={clockAt(hour)} className="py-2 [&>span:first-child]:bg-white/25 [&>span:first-child>span]:bg-brand-cream" min={0} max={23} step={1} value={[hour]} onValueChange={([h]) => setAim(h)} />
          <span className="min-w-16 whitespace-nowrap text-end text-lg">{v ? <Money n={v} /> : "–"}</span>
        </div>
        <Told at={line}><b className="text-white">{line}</b> {say("An example day. Turn the shadow to any hour.")}</Told>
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

/* ── THE DNA ── the trades as a chart of candles, which twists into a strand that turns. A gain is a full candle, a loss an open one, so nobody needs the colours to tell them apart. The longer, the more money. Over one candle at a time stands what its trade brought. */
/** Dollars won or lost, the oldest first, and the habit behind it: patience, hurry, or one of the best days. */
const RUNGS = "60P -40 85P 30 -120H -95H 45 70P 110B 130B -20B 90B -35 55P -150H 40H -60 95P 75 -110H -85H 50 -30P 65P 140B 105B -25 80P 45 -130H 35 90P -45 120B 150B 95B 70P -55H 85P 100P".split(" ").map(s => ({ net: parseInt(s), by: s.replace(/[-\d]/g, "") }));
/** Where a candle stands in the chart: on the balance up to that trade, from -1 for the lowest to 1 for the highest. */
const SUMS = RUNGS.map((g, i) => total(RUNGS.slice(0, i)) + g.net / 2), LOWEST = Math.min(...SUMS), LEVEL = SUMS.map(v => (v - LOWEST) / (Math.max(...SUMS) - LOWEST) * 2 - 1);
const LONG = 296, ROUND = 98, BAND = 38, GAP = 14.4, TILT = 0.27, COS = Math.cos(TILT), SIN = -Math.sin(TILT), MID = [334, 244], alongAt = (i: number) => (i - (RUNGS.length - 1) / 2) * GAP;
/** Where something stands on the picture: `x` along the strand, `r` from its middle, `a` how far round; and how near it is. The newer end comes a little closer. */
const onStrand = (x: number, r: number, a: number) => { const y = -Math.cos(a) * r, near = 1300 / (1300 + Math.sin(a) * r - x * 0.16); return [MID[0] + (x * COS - y * SIN) * near, MID[1] + (x * SIN + y * COS) * near, near] as const; };
const WHITE = rgb("#ffffff");
const HABITS = [
  { by: "", icon: Dna, name: "Your DNA", says: "40 example trades, one on each rung.", mood: "#4a5fd6", ink: "#f1ede3" },
  { by: "P", icon: Hourglass, name: "Patience", says: "The trades you waited for.", mood: "#2f9fb0", ink: "#a9e4ee" },
  { by: "H", icon: Zap, name: "Hurry", says: "The trades you jumped into.", mood: "#b8479a", ink: "#ffc2ea" },
  { by: "B", icon: Star, name: "Best days", says: "The days you were at your best.", mood: "#f0682c", ink: "#ffe19a" },
] as const;
/** One half turn of a ribbon, from fold to fold: in front it shines, behind it lies in the shade. `run`: its points, each along the strand and how far round. `sweep`: a light that passes along it. */
function paintRibbon(ctx: CanvasRenderingContext2D, run: number[][], tone: typeof WHITE, front: boolean, there: number, sweep: number) {
  const [from, to] = [run[0], run[run.length - 1]].map(([x, a]) => onStrand(x, ROUND, a)), face = ctx.createLinearGradient(from[0], from[1], to[0], to[1]), rim = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
  for (let c = 0; c <= 10; c++) {
    const [x, a] = run[Math.round((run.length - 1) * c / 10)], lit = -Math.sin(a), seen = clamp((LONG - Math.abs(x)) / 60, 0, 1) * there, shine = Math.exp(-(((x - sweep) / 50) ** 2));
    const color = front ? mix(mix(DEEP, tone, clamp(0.58 + lit * 0.5, 0, 1)), WHITE, clamp(lit - 0.62, 0, 0.38) + shine * lit * 0.5) : mix(DEEP, tone, 0.42 + lit * 0.2 + shine * 0.25);
    face.addColorStop(c / 10, css(color, seen)); rim.addColorStop(c / 10, css(mix(color, WHITE, front ? 0.55 : 0.12), seen * (front ? 0.9 : 0.5)));
  }
  const line = (points: (readonly number[])[]) => { ctx.beginPath(); for (const [x, y] of points) ctx.lineTo(x, y); }, [left, right] = [-BAND / 2, BAND / 2].map(by => run.map(([x, a]) => onStrand(x + by, ROUND, a)));
  line([...left, ...right.slice().reverse()]); ctx.closePath(); ctx.fillStyle = ctx.strokeStyle = face; ctx.lineWidth = 3.4; ctx.fill(); ctx.stroke();
  ctx.strokeStyle = rim; ctx.lineWidth = 1; for (const side of [left, right]) { line(side); ctx.stroke(); }
}

/** How a candle stands: its middle and half its length, from -1 to 1 between the ribbons. In the chart it stands at the height of the balance, in the strand near its middle. */
const candle = (i: number, twist: number) => [LEVEL[i] * 0.56 * (1 - twist * 0.8), (0.12 + Math.abs(RUNGS[i].net) / 150 * 0.36) * (0.5 + 0.5 * twist)];

export function TradeDna({ on, live, play, onMood }: FigureProps) {
  const [habit, setHabit] = useState(0), { by, says, mood, ink } = HABITS[habit];
  useEffect(() => { if (on) onMood(mood); }, [on, mood, onMood]);
  useEffect(() => {
    if (!on || !play) return;
    setHabit(0);
    const next = [1, 2, 3].map(h => setTimeout(() => setHabit(h), 4500 + h * 3500));
    return () => next.forEach(clearTimeout);
  }, [on, play]);
  const mine = RUNGS.flatMap((g, i) => !by || g.by === by ? i : []);
  const q = useRef({ time: 0, turn: 0.5, spin: 0.5, held: null as number | null, finger: null as [number, number] | null, color: rgb("#f1ede3"), read: 4, told: 0, lit: RUNGS.map(() => 1) });
  useEffect(() => { if (on) q.current.time = 0; }, [on]);
  const where = (e: PointerEvent<HTMLCanvasElement>): [number, number] => { const b = e.currentTarget.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * WIDE, (e.clientY - b.top) / b.height * HIGH]; };
  const draw: Draw = (ctx, _, __, ___, step, quiet) => {
    const s = q.current, near = (speed: number) => 1 - Math.exp(-step * speed);
    // For someone who asked for less motion the strand stands there from the start, and does not turn by itself.
    s.time += step; s.color = mix(s.color, rgb(ink), near(3));
    const age = quiet ? 99 : s.time, way = clamp((age - 1.9) / 1.8, 0, 1), twist = way * way * (3 - 2 * way), there = clamp(age / 0.7, 0, 1), angle = (x: number) => (x * 2.25 * Math.PI / LONG + s.turn) * twist;
    if (s.held === null && !quiet) { s.spin += (0.5 - s.spin) * near(1.5); s.turn += s.spin * step; }
    // The trade that is read: the one under the finger, or one after the other. Its sign fades out before the next one fades in.
    const since = s.time - (quiet ? 0.6 : 3.5), turns = by ? mine : mine.filter(i => i % 5 === 4), f = s.finger, want = f && ((f[0] - MID[0]) * COS + (f[1] - MID[1]) * SIN) / GAP + (RUNGS.length - 1) / 2;
    const next = want === null ? turns[Math.floor(Math.max(since, 0) * 0.9) % turns.length] : mine.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a);
    if (next === s.read && since > 0) s.told += (1 - s.told) * near(7); else if ((s.told -= step * 5) <= 0) { s.told = 0; s.read = next; }

    const bands: [number[][], typeof WHITE][][] = [[], []];
    [s.color, GOLD].forEach((tone, k) => {
      let run: number[][] = [], side = -1;
      for (let i = 0; i <= 120; i++) {
        const x = (i / 60 - 1) * LONG, a = angle(x) + k * Math.PI, now = +(Math.sin(a) < 0.001);
        if (now !== side) { run.push([x, a]); run = []; bands[now].push([run, tone]); side = now; }
        run.push([x, a]);
      }
    });
    const sweep = quiet ? 9999 : ((age * 0.42) % 1.9 - 0.45) * 2 * LONG - LONG, ribbons = (front: number) => { for (const [run, tone] of bands[front]) if (run.length > 1) paintRibbon(ctx, run, tone, !!front, there, sweep); };
    ctx.lineJoin = ctx.lineCap = "round";
    ribbons(0);
    RUNGS.forEach(({ net, by: why }, i) => {
      s.lit[i] += ((!by || why === by ? 1 : 0.13) - s.lit[i]) * near(4);
      const a = angle(alongAt(i)), [x0, y0, size] = onStrand(alongAt(i), ROUND - 1, a), [x1, y1] = onStrand(alongAt(i), ROUND - 1, a + Math.PI), full = Math.hypot(x0 - x1, y0 - y1) / 2, come = clamp((age - 0.5 - i * 0.012) * 4, 0, 1);
      const [middle, length] = candle(i, twist), half = length * come, reach = half + 0.14 + twist * 0.86, told = i === s.read ? s.told : 0;
      // Seen from its end a candle is a small square.
      const wide = (10 + told * 3.5) * size, tall = Math.max(half * full * 2, wide * 0.9), tone = net < 0 ? DOWN : UP, body = mix(DEEP, tone, 0.42 + 0.58 * Math.abs(Math.cos(a))), box = (by: number) => { ctx.beginPath(); ctx.roundRect(-tall / 2 - by, -wide / 2 - by, tall + 2 * by, wide + 2 * by, 2.5 + by); };
      ctx.save(); ctx.translate((x0 + x1) / 2, (y0 + y1) / 2); ctx.rotate(full > 2 ? Math.atan2(y0 - y1, x0 - x1) : -Math.PI / 2 - TILT);
      ctx.globalAlpha = s.lit[i] * come; ctx.strokeStyle = css(mix(tone, WHITE, 0.2), 0.75); ctx.lineWidth = 1.7 * size;
      ctx.beginPath(); ctx.moveTo(Math.max(middle - reach, -1) * full, 0); ctx.lineTo(Math.min(middle + reach, 1) * full, 0); ctx.stroke();
      ctx.translate(middle * full, 0);
      if (told) { ctx.fillStyle = css(tone, 0.28 * told); box(6); ctx.fill(); }
      if (net < 0) { ctx.fillStyle = css(mix(DEEP, tone, 0.18)); ctx.strokeStyle = css(body); ctx.lineWidth = 2.2 * size; box(-1); ctx.fill(); ctx.stroke(); }
      else { ctx.fillStyle = css(body); box(0); ctx.fill(); ctx.fillStyle = css(WHITE, 0.24); ctx.beginPath(); ctx.roundRect(-tall / 2, -wide / 2, tall, wide * 0.36, 2.5); ctx.fill(); }
      ctx.restore();
    });
    ribbons(1);

    const { net } = RUNGS[s.read], tone = net < 0 ? DOWN : UP, text = `${net < 0 ? "−" : ""}$ ${Math.abs(net)}`, x = alongAt(s.read), a = angle(x), [foot, other] = [a, a + Math.PI].map(v => onStrand(x, ROUND, v)), [over, high] = onStrand(x, ROUND + 42, 0), top = foot[1] < other[1] ? foot : other;
    ctx.globalAlpha = s.told; ctx.font = '700 25px "Open Sans", sans-serif'; ctx.textAlign = "center";
    const half = ctx.measureText(text).width / 2 + 15, mx = clamp(over, half + 3, WIDE - half - 3), my = Math.max(high, 24);
    ctx.strokeStyle = css(tone); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(top[0], top[1]); ctx.stroke();
    ctx.fillStyle = css(mix(DEEP, tone, 0.14)); ctx.beginPath(); ctx.roundRect(mx - half, my - 21, half * 2, 42, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = css(mix(tone, WHITE, 0.3)); ctx.fillText(text, mx, my + 9); ctx.globalAlpha = 1;
  };
  return (
    <figure className="min-w-0">
      <LiveCanvas on={live} box={[WIDE, HIGH]} draw={draw} dir="ltr" role="img" aria-label={`${say("Your trading DNA. Yours to change.")} ${say(HABITS[0].says)}`} className="habit-board block w-full cursor-grab touch-pan-y select-none active:cursor-grabbing" style={{ aspectRatio: `${WIDE} / ${HIGH}` }}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); q.current.held = where(e)[0]; }}
        onPointerMove={e => { const s = q.current, p = where(e); if (s.held !== null) { const by = (p[0] - s.held) * 0.011; s.turn += by; s.spin = clamp(by * 40, -6, 6); s.held = p[0]; } s.finger = p; }}
        onPointerUp={e => { q.current.held = null; if (e.pointerType !== "mouse") q.current.finger = null; }} onPointerCancel={() => { q.current.held = null; q.current.finger = null; }} onPointerLeave={() => { if (q.current.held === null) q.current.finger = null; }} />
      <Under>
        <Chips label={say("What your trades can show")}>
          {HABITS.map(({ by, icon: Icon, name }, i) => <Chip key={by} on={i === habit} onClick={() => setHabit(i)}><Icon aria-hidden />{say(name)}</Chip>)}
        </Chips>
        <Told at={habit}><b className="text-white">{say(says)}</b> <Money n={total(mine.map(i => RUNGS[i]))} /> · {say("Touch it, and turn it.")}</Told>
      </Under>
    </figure>
  );
}

/* ── FROM ONE TO THE NEXT ── the picture that leaves comes apart into its squares, and they fly to their places in the one that comes. */
type Piece = { at: number[][]; color: typeof WHITE };
const tint = (net: number, strong = 0.6) => mix(rgb("#35579a"), net < 0 ? DOWN : UP, strong), lying = (x: number, y: number, a: number) => [[x, y - a / 2], [x + a, y], [x, y + a / 2], [x - a, y]];
const TINTS = ["#d2a94f", "#6fb1ec", "#a78be6", "#5cc0c4", "#e38bbb", "#d8d1c0"].map(rgb);
/** What each figure is made of, when it comes and when it `leaves`: the corners of every piece, in the units of the board. */
const MADE_OF: Record<string, (scene: HTMLElement, leaves: boolean) => Piece[]> = {
  feelings: () => TRADES.map(({ c, r, net }) => { const [x, y] = at(c, r); return { at: lying(x, y + 21 + LIFT, 42), color: tint(net, 0.25) }; }),
  numbers: scene => [...scene.querySelectorAll<HTMLElement>(".nm-day:not([data-net='0'])")].map(day => {
    let x = 0, y = 0, el = day;
    for (; !el.matches(".nm"); el = el.offsetParent as HTMLElement) { x += el.offsetLeft; y += el.offsetTop; }
    const k = WIDE / el.offsetWidth, [l, t, r, b] = [x, y, x + day.offsetWidth, y + day.offsetHeight].map(v => v * k);
    return { at: [[l, t], [r, t], [r, b], [l, b]], color: tint(Number(day.dataset.net)) };
  }),
  dna: (_, leaves) => RUNGS.map(({ net }, i) => {
    const [middle, half] = candle(i, +leaves), corner = (x: number, y: number) => onStrand(alongAt(i) + x, ROUND * y, Math.PI).slice(0, 2);
    return { at: [corner(-5, -middle - half), corner(5, -middle - half), corner(5, half - middle), corner(-5, half - middle)], color: net < 0 ? DOWN : UP };
  }),
  accounts: (_, leaves) => CAME.map((t, i) => { const [x, y] = at(i % 8, i >> 3); return leaves ? { at: lying(x, y + 21 - t.h, 24), color: TINTS[t.from] } : { at: lying(x, y + 21, 42), color: rgb((i + (i >> 3)) % 2 ? "#22396b" : "#4c6dae") }; }),
  hours: (_, leaves) => HOURS.map((v, h) => { const [x, y] = onDial(h, RING); return { at: lying(x, y - (leaves ? 5 + Math.abs(v) / 230 * 104 : 0), 16), color: v ? tint(v) : GOLD }; }),
};
export function Flight({ from, to }: { from: string; to: string }) {
  const pairs = useRef<[Piece, Piece][]>(null), began = useRef(0);
  const draw: Draw = ctx => {
    const all = pairs.current ??= (() => {
      const [a, b] = [from, to].map((id, i) => MADE_OF[id](document.getElementById(`figure-${id}`)!, !i)), n = Math.max(a.length, b.length);
      return Array.from({ length: n }, (_, i) => [a[Math.floor(i * a.length / n)], b[Math.floor(i * b.length / n)]]);
    })();
    // By the clock on the wall, as the pictures fade: a slow device shows fewer moments of it, and none too late.
    const now = (performance.now() - (began.current ||= performance.now())) / 1000;
    all.forEach(([a, b], i) => {
      // One after the other they lift off, and the picture under them fades. They stay until the next one has come up where they lie.
      const since = now - i / all.length * 0.4, t = clamp((since - 0.05) / 0.85, 0, 1), k = t * t * (3 - 2 * t), up = Math.sin(Math.PI * k), high = up * (38 + i * 29 % 50), turn = up * (i % 2 ? 0.7 : -0.7);
      const corners = a.at.map(([x, y], c) => [x + (b.at[c][0] - x) * k, y + (b.at[c][1] - y) * k]), [mx, my] = [0, 1].map(v => corners.reduce((sum, c) => sum + c[v], 0) / 4), color = mix(a.color, b.color, k);
      ctx.globalAlpha = clamp(since / 0.15, 0, 1) * clamp((1.7 - now) / 0.35, 0, 1);
      const face = (down: number, fill: string) => { ctx.fillStyle = fill; ctx.beginPath(); for (const [x, y] of corners) { const dx = x - mx, dy = y - my; ctx.lineTo(mx + dx * Math.cos(turn) - dy * Math.sin(turn), my + dx * Math.sin(turn) + dy * Math.cos(turn) - high + down); } ctx.fill(); };
      face(5, css(mix(color, DEEP, 0.55))); face(0, css(color));
    });
  };
  return <LiveCanvas on box={[WIDE, HIGH]} draw={draw} dir="ltr" aria-hidden className="hero-flight" style={{ aspectRatio: `${WIDE} / ${HIGH}` }} />;
}
