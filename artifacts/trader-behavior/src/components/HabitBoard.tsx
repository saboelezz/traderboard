import { useEffect, useState, type CSSProperties } from "react";
import { HeartCrack, Hourglass, MoonStar, Rocket } from "lucide-react";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/**
 * "Your habits have a shape": 64 trades standing on a chessboard, for the landing page. A tower's height is its result, green is a
 * gain and red a loss, and pressing a feeling leaves only what it built. The trades are invented; every figure is added up from them.
 */
const FEELINGS = [
  { id: "R", icon: HeartCrack, mood: "#c9404c", name: "Revenge", habit: "Bigger trades after a loss" },
  { id: "H", icon: Hourglass, mood: "#7d55cf", name: "Hope", habit: "Holding losers too long" },
  { id: "E", icon: Rocket, mood: "#f0682c", name: "Excitement", habit: "Buying right after a jump" },
  { id: "T", icon: MoonStar, mood: "#3c47b0", name: "Tiredness", habit: "Late-night trades" },
] as const;
type Feeling = (typeof FEELINGS)[number]["id"];

/** Dollars won or lost, and the feeling behind it. The back corner of the board comes first. */
const TRADES = `
  40   55  -90R  -60   30  -70H -150H -110H
  35  -80R -190R -140R  45   60 -210H -130H
  50 -120R -260R -170R -40   35  -90H   55
  45   60  -95R   70   40   30  -60T  -85T
 -70E  35   50    65   55  -25   45  -110T
-130E -95E  40    80   70   50  -75T   60
 -85E -60E  55    45   90   60   35    40
  30   45   60   -30   75   50   65    80`.trim().split(/\s+/).map(s => ({ net: parseInt(s), by: (s.match(/[A-Z]/)?.[0] ?? null) as Feeling | null }));
const total = (list: typeof TRADES) => list.reduce((sum, t) => sum + t.net, 0);

/** Half a square across and down, and the height of the tallest tower. */
export const B = 21;
export const A = 42, TALL = 190, TOP = 114, MID = 8 * A + 8;
const MOST = Math.max(...TRADES.map(t => Math.abs(t.net)));
export const at = (c: number, r: number) => [MID + (c - r) * A, TOP + (c + r) * B] as const;
const SKEW = Math.atan(B / A) * 180 / Math.PI;
const [LEFT] = at(0, 8), [RIGHT] = at(8, 0), [, FOOT] = at(8, 8), SIDE = FOOT - B * 8;
/** The room the board and its towers take, for the drawing around them. */
export const BOARD_BOX = `0 0 ${2 * MID} ${FOOT + 26}`;

/** The empty board. `gold`: squares that were won, counted from the back corner. */
export const BareBoard = ({ gold = [] }: { gold?: number[] }) => (
  <>
    <path d={`M${LEFT} ${SIDE}L${MID} ${FOOT}L${RIGHT} ${SIDE}v16L${MID} ${FOOT + 16}L${LEFT} ${SIDE + 16}z`} className="hb-slab" />
    {Array.from({ length: 64 }, (_, i) => { const [x, y] = at(i % 8, i >> 3); return <path key={i} d={`M${x} ${y}l${A} ${B}l${-A} ${B}l${-A} ${-B}z`} className={gold.includes(i) ? "hb-won" : (i + (i >> 3)) % 2 ? "hb-dark" : "hb-light"} />; })}
    <path d={`M${LEFT} ${SIDE}L${MID} ${FOOT}L${RIGHT} ${SIDE}L${MID} ${TOP}z`} className="hb-rim" />
  </>
);

/** A block standing with the middle of its foot at x, y: `a` half as wide as it is, `h` high. `turn`: its place in line when they rise. */
export function Block({ x, y, a, h, turn = 0, tone, quiet, onClick }: { x: number; y: number; a: number; h: number; turn?: number; tone: "up" | "down" | "gold"; quiet?: boolean; onClick?: () => void }) {
  const b = a * B / A;
  return (
    <g className={cn("hb-tower", onClick && "cursor-pointer")} data-tone={tone} data-quiet={quiet || undefined} style={{ "--h": h, "--i": turn } as CSSProperties} onClick={onClick}>
      <g transform={`translate(${x - a} ${y}) skewY(${SKEW})`}><rect y="-1" width={a} height="1" className="hb-side hb-l" /></g>
      <g transform={`translate(${x} ${y + b}) skewY(${-SKEW})`}><rect y="-1" width={a} height="1" className="hb-side hb-r" /></g>
      <path d={`M${x} ${y - b}l${a} ${b}l${-a} ${b}l${-a} ${-b}z`} className="hb-top" />
    </g>
  );
}

/** A tower on square `i`, `h` high and `slim` of the square wide. */
export function Tower({ i, h, slim, tone, quiet, onClick }: { i: number; h: number; slim: number; tone: "up" | "down"; quiet: boolean; onClick?: () => void }) {
  const [x, y] = at(i % 8, i >> 3);
  return <Block x={x} y={y + B} a={A * slim} h={h} turn={(i % 8) + (i >> 3)} tone={tone} quiet={quiet} onClick={onClick} />;
}

/** What a figure on the blue first part of the landing page is told: whether it is the one shown, and whether it may play by itself. `drawn`: whether its board may be drawn yet; until then only its room is kept. `onMood` colours the light around it. */
export interface FigureProps { on: boolean; play: boolean; drawn: boolean; onMood: (color: string) => void }

/** `said`: the words beside it already say it is a loss, so it needs no minus. */
export const Money = ({ n, said }: { n: number; said?: boolean }) => <bdi dir="ltr" className={cn("whitespace-nowrap font-bold tabular-nums", n < 0 ? "text-red-400" : "text-emerald-400")}>{n < 0 && !said && "−"}$&nbsp;{Math.abs(n).toLocaleString("en")}</bdi>;

export function HabitBoard({ on, play, drawn, onMood }: FigureProps) {
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  useEffect(() => {
    if (!on || !play) return;
    let i = 0; setFeeling(null);
    const next = setInterval(() => setFeeling(FEELINGS[i++ % FEELINGS.length].id), 2300);
    return () => clearInterval(next);
  }, [on, play]);
  const chosen = FEELINGS.find(f => f.id === feeling), its = TRADES.filter(t => t.by === feeling);
  useEffect(() => { if (on) onMood(chosen?.mood ?? "#3f6fc4"); }, [on, chosen, onMood]);
  const all = total(TRADES), without = all - total(its);
  return (
    <figure className="min-w-0">
      <svg viewBox={BOARD_BOX} role="img" aria-label={say("A chessboard where every square is a trade. Green towers are gains, red towers are losses.")} className="habit-board block h-auto w-full">
        {drawn && <BareBoard />}
        {drawn && TRADES.map((t, i) => {
          const quiet = feeling !== null && t.by !== feeling;
          return <Tower key={i} i={i} h={quiet || !on ? 1 : 6 + Math.abs(t.net) / MOST * TALL} slim={t.net < 0 ? 0.6 : 0.5} tone={t.net < 0 ? "down" : "up"} quiet={quiet} onClick={t.by ? () => setFeeling(t.by === feeling ? null : t.by) : undefined} />;
        })}
      </svg>
      <figcaption className="mt-2 space-y-3">
        <div role="group" aria-label={say("Press a feeling")} className="flex flex-wrap justify-center gap-2">
          {FEELINGS.map(({ id, icon: Icon, name }) => (
            <button key={id} type="button" aria-pressed={feeling === id} onClick={() => setFeeling(feeling === id ? null : id)} className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white", feeling === id ? "border-brand-cream bg-brand-cream text-brand" : "border-white/25 text-white hover:border-white/60")}>
              <Icon className="h-4 w-4" aria-hidden />{say(name)}
            </button>
          ))}
        </div>
        <p aria-live="polite" className="min-h-12 text-balance text-center leading-relaxed text-white/90">
          {chosen
            ? <><b className="text-white">{say(chosen.habit)}.</b> {say("{n} trades took", { n: its.length })} <Money n={total(its)} said />. {say("Without them, this account would be")} <Money n={without} said /> {without < 0 ? say("behind") : say("ahead")}.</>
            : <>{say("64 example trades, one on each square. Together they lost")} <Money n={all} said />. {say("Press a feeling to see what it built.")}</>}
        </p>
      </figcaption>
    </figure>
  );
}
