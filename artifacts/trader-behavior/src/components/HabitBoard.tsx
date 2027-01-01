import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** The standing chessboard of the landing page, with its blocks and towers. The figures on it are in HeroFigures.tsx, FirstMoves.tsx and OpponentBoard.tsx. */

/** Half a square across and down. */
export const A = 42, B = 21;
const TOP = 114, MID = 8 * A + 8;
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

/** `said`: the words beside it already say it is a loss, so it needs no minus. */
export const Money = ({ n, said }: { n: number; said?: boolean }) => <bdi dir="ltr" className={cn("whitespace-nowrap font-bold tabular-nums", n < 0 ? "text-red-400" : "text-emerald-400")}>{n < 0 && !said && "−"}$&nbsp;{Math.abs(n).toLocaleString("en")}</bdi>;
