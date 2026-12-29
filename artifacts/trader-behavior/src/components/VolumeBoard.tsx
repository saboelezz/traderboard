import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/**
 * The market as a chessboard, for the landing page: time runs across, price runs up, and every square the
 * price touched holds what was sold and bought there. The trader's moves are marked the way chess players
 * mark a game. All numbers are invented. It is a drawing, not a market chart feature.
 */
const COLUMNS = [
  // open and close count rows from the top; sold and bought start at the row `top`
  { open: 6.4, close: 4.6, top: 4, busiest: 4, sold: [57, 67, 29], bought: [87, 52, 52] },
  { open: 4.6, close: 2.9, top: 2, busiest: 2, sold: [72, 29, 21], bought: [56, 70, 54] },
  { open: 2.9, close: 0.8, top: 0, busiest: 0, sold: [87, 60, 67, 18], bought: [148, 123, 45, 39] },
  { open: 0.8, close: 3.4, top: 0, busiest: 0, sold: [120, 83, 73, 21], bought: [75, 64, 34, 23] },
  { open: 3.4, close: 5.3, top: 3, busiest: 5, sold: [53, 68, 81], bought: [28, 43, 52] },
  { open: 5.3, close: 7.1, top: 4, busiest: 7, sold: [38, 80, 114, 134], bought: [24, 35, 45, 70] },
  { open: 7.1, close: 5.2, top: 4, busiest: 5, sold: [31, 45, 38, 33], bought: [80, 87, 81, 47] },
  { open: 5.2, close: 3.3, top: 2, busiest: 3, sold: [39, 44, 31, 27], bought: [78, 109, 76, 47] },
];
export type Mark = "!" | "!!" | "?" | "??";
/** Column of the board, and the mark its move gets. */
const MOVES: [number, Mark][] = [[0, "!"], [2, "??"], [4, "??"], [5, "?"], [7, "!!"]];
const GREEN = "#34C78A", CORAL = "#FF7A70", CREAM = "#F1EDE3", NAVY = "#0F1C37", MUTED = "#C3CEE4";
export const MARK: Record<Mark, [string, string]> = { "!": [GREEN, NAVY], "!!": [GREEN, NAVY], "??": [CORAL, NAVY], "?": ["#F2B23E", NAVY] };
const Q = 62, X0 = 62, Y0 = 18;
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const BUSIEST = Math.max(...COLUMNS.flatMap(c => c.sold.map((s, i) => s + c.bought[i])));

function Badge({ x, y, mark, r }: { x: number; y: number; mark: Mark; r: number }) {
  const [fill, ink] = MARK[mark];
  return <g><circle cx={x} cy={y} r={r} fill={fill} stroke="#fff" strokeWidth={r / 7} /><text x={x} y={y + r * 0.38} fontSize={r * 1.12} fontWeight="700" textAnchor="middle" fill={ink}>{mark}</text></g>;
}

export const MoveMark = ({ mark }: { mark: Mark }) => <svg viewBox="0 0 36 36" className="h-8 w-8 shrink-0" aria-hidden="true"><Badge x={18} y={18} mark={mark} r={15.5} /></svg>;

/** `active`: which of the marked moves to look at; the rest of the board steps back. */
export function VolumeBoard({ className, active }: { className?: string; active?: number }) {
  const now = active === undefined ? undefined : MOVES[active][0], away = (i: number) => ({ opacity: now === undefined || now === i ? 1 : 0.42, transition: "opacity .35s" });
  return (
    <svg viewBox="0 0 580 584" direction="ltr" overflow="visible" role="img" aria-label={say("A chessboard drawn as a market: time across, price up, and the volume in each square. Marks show the trader's good moves and lessons.")} className={cn("block h-auto w-full", className)} xmlns="http://www.w3.org/2000/svg">
      {Array.from({ length: 64 }, (_, i) => <rect key={i} x={X0 + (i % 8) * Q} y={Y0 + Math.floor(i / 8) * Q} width={Q} height={Q} fill={(i + Math.floor(i / 8)) % 2 === 0 ? "#35579A" : "#22396B"} />)}
      {COLUMNS.map((c, i) => {
        const x = X0 + i * Q, up = c.close < c.open, from = Y0 + Math.min(c.open, c.close) * Q, h = (sum(c.sold) + sum(c.bought)) / 760 * 40;
        return (
          <g key={i} style={away(i)}>
            {c.sold.map((sold, k) => {
              const bought = c.bought[k], y = Y0 + (c.top + k) * Q;
              return <g key={k}><rect x={x} y={y} width={Q} height={Q} fill={bought > sold ? GREEN : CORAL} opacity={0.22 + 0.6 * (sold + bought) / BUSIEST} /><text x={x + Q / 2 + 3} y={y + Q / 2 + 5} fontSize="13" fontWeight="600" textAnchor="middle" fill="#fff">{sold}×{bought}</text></g>;
            })}
            <rect x={x + 1.5} y={Y0 + c.busiest * Q + 1.5} width={Q - 3} height={Q - 3} fill="none" stroke={CREAM} strokeWidth="2.5" />
            <rect x={x + 3.5} y={from} width="5" height={Math.abs(c.open - c.close) * Q} fill={up ? NAVY : CREAM} stroke={CREAM} strokeWidth="1.3" />
            <rect x={x + 10} y={572 - h} width={Q - 20} height={h} rx="2" fill={up ? GREEN : CORAL} opacity=".85" />
          </g>
        );
      })}
      {MOVES.map(([i, mark]) => <g key={i} style={away(i)}><Badge x={X0 + i * Q + Q - 3} y={Y0 + COLUMNS[i].busiest * Q + 3} mark={mark} r={now === i ? 22 : 15} /></g>)}
      <g fontSize="14" fontWeight="600" fill={MUTED} textAnchor="end"><text x={X0 - 10} y={Y0 + 14}>{say("Price")}</text><text x={X0 - 6} y="571">{say("Volume")}</text></g>
    </svg>
  );
}
