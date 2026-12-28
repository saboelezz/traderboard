import { useState, type CSSProperties } from "react";
import { HeartCrack, Hourglass, MoonStar, Rocket } from "lucide-react";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/**
 * "Your habits have a shape": 64 trades standing on a chessboard, for the landing page. A tower's height is its result, green is a
 * gain and red a loss, and pressing a feeling leaves only what it built. The trades are invented; every figure is added up from them.
 */
const FEELINGS = [
  { id: "R", icon: HeartCrack, name: "Revenge", habit: "Bigger trades after a loss" },
  { id: "H", icon: Hourglass, name: "Hope", habit: "Holding losers too long" },
  { id: "E", icon: Rocket, name: "Excitement", habit: "Buying right after a jump" },
  { id: "T", icon: MoonStar, name: "Tiredness", habit: "Late-night trades" },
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
const A = 42, B = 21, TALL = 190, TOP = 114, MID = 8 * A + 8;
const MOST = Math.max(...TRADES.map(t => Math.abs(t.net)));
const at = (c: number, r: number) => [MID + (c - r) * A, TOP + (c + r) * B] as const;
const SKEW = Math.atan(B / A) * 180 / Math.PI;

const Money = ({ n }: { n: number }) => <bdi dir="ltr" className={cn("font-bold tabular-nums", n < 0 ? "text-red-400" : "text-emerald-400")}>$&nbsp;{Math.abs(n).toLocaleString("en")}</bdi>;

export function HabitBoard() {
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  const chosen = FEELINGS.find(f => f.id === feeling), its = TRADES.filter(t => t.by === feeling);
  const all = total(TRADES), without = all - total(its);
  const [left] = at(0, 8), [right] = at(8, 0), [, foot] = at(8, 8), side = foot - B * 8;
  return (
    <figure className="min-w-0">
      <svg viewBox={`0 0 ${2 * MID} ${foot + 26}`} role="img" aria-label={say("A chessboard where every square is a trade. Green towers are gains, red towers are losses.")} className="habit-board block h-auto w-full">
        <path d={`M${left} ${side}L${MID} ${foot}L${right} ${side}v16L${MID} ${foot + 16}L${left} ${side + 16}z`} className="hb-slab" />
        {TRADES.map((_, i) => { const [x, y] = at(i % 8, i >> 3); return <path key={i} d={`M${x} ${y}l${A} ${B}l${-A} ${B}l${-A} ${-B}z`} className={(i + (i >> 3)) % 2 ? "hb-dark" : "hb-light"} />; })}
        <path d={`M${left} ${side}L${MID} ${foot}L${right} ${side}L${MID} ${TOP}z`} className="hb-rim" />
        {TRADES.map((t, i) => {
          const [x, y] = at(i % 8, i >> 3), a = A * 0.8, b = B * 0.8, cy = y + B, quiet = feeling !== null && t.by !== feeling;
          const h = quiet ? 1 : 6 + Math.abs(t.net) / MOST * TALL;
          return (
            <g key={i} className={cn("hb-tower", t.by && "cursor-pointer")} data-tone={quiet ? "quiet" : t.net < 0 ? "down" : "up"} style={{ "--h": h, "--i": (i % 8) + (i >> 3) } as CSSProperties} onClick={() => t.by && setFeeling(t.by === feeling ? null : t.by)}>
              <g transform={`translate(${x - a} ${cy}) skewY(${SKEW})`}><rect y="-1" width={a} height="1" className="hb-side hb-l" /></g>
              <g transform={`translate(${x} ${cy + b}) skewY(${-SKEW})`}><rect y="-1" width={a} height="1" className="hb-side hb-r" /></g>
              <path d={`M${x} ${cy - b}l${a} ${b}l${-a} ${b}l${-a} ${-b}z`} className="hb-top" />
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 space-y-4">
        <div role="group" aria-label={say("Press a feeling")} className="flex flex-wrap justify-center gap-2">
          {FEELINGS.map(({ id, icon: Icon, name }) => (
            <button key={id} type="button" aria-pressed={feeling === id} onClick={() => setFeeling(feeling === id ? null : id)} className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white", feeling === id ? "border-brand-cream bg-brand-cream text-brand" : "border-white/25 text-white hover:border-white/60")}>
              <Icon className="h-4 w-4" aria-hidden />{say(name)}
            </button>
          ))}
        </div>
        <p aria-live="polite" className="min-h-12 text-balance text-center leading-relaxed text-white/80">
          {chosen
            ? <><b className="text-white">{say(chosen.habit)}.</b> {say("{n} trades took", { n: its.length })} <Money n={total(its)} />. {say("Without them this account stands at")} <Money n={without} /> {without < 0 ? say("lost") : say("gained")}.</>
            : <>{say("64 example trades, one on each square, ending at")} <Money n={all} /> {say("lost")}. {say("Press a feeling to see what it built.")}</>}
        </p>
      </figcaption>
    </figure>
  );
}
