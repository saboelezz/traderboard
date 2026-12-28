import { useRef, useState, type CSSProperties } from "react";
import { Check, RotateCcw } from "lucide-react";
import { at, B, BareBoard, BOARD_BOX, Tower } from "@/components/HabitBoard";
import { Rook } from "@/components/Logo";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** Each stands on the far row, in column `c`, `h` high: what the feeling says, and what your plan answers. */
const OPPONENTS = [
  { c: 0, h: 92, name: "Greed", says: "Just a little more.", answer: "This was my target." },
  { c: 2, h: 70, name: "Fear", says: "Get out now!", answer: "My limit still has room." },
  { c: 4, h: 165, name: "Revenge", says: "Win it back!", answer: "The next trade can wait." },
  { c: 6, h: 96, name: "Hurry", says: "It’s leaving without you!", answer: "There is always another one." },
] as const;
/** The rook's first square, its front row, and how long one straight line takes. */
const HOME = 3, FRONT = 7, LEG = 420;
const place = (c: number, r: number) => { const [x, y] = at(c, r); return `translate(${x}px, ${y + B}px)`; };

/** "Your real opponent isn't the market", for the foot of the landing page: your rook against four feelings. It moves as in chess, straight along the board, and answers them one by one. */
export function OpponentBoard({ className }: { className?: string }) {
  const [met, setMet] = useState<number[]>([]), [wait, setWait] = useState(0);
  const rook = useRef<SVGGElement>(null);
  const last = OPPONENTS[met.at(-1) ?? -1], won = met.length === OPPONENTS.length;
  const move = (i: number) => {
    if (met.includes(i)) return;
    const to = OPPONENTS[i].c, from = last?.c ?? HOME;
    const path = [...(last ? [[from, 0]] : []), [from, FRONT], ...(from === to ? [] : [[to, FRONT]]), [to, 0]];
    const time = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : (path.length - 1) * LEG;
    rook.current?.animate(path.map(([c, r]) => ({ transform: place(c, r), easing: "ease-in-out" })), time);
    setWait(time * 0.85);
    setMet([...met, i]);
  };
  return (
    <figure className={cn("min-w-0", className)}>
      <svg viewBox={BOARD_BOX} direction="ltr" role="img" aria-label={say("A chessboard with your rook on one side, and greed, fear, revenge and hurry on the other.")} className="habit-board block h-auto w-full overflow-visible" style={{ "--hb-wait": `${wait}ms` } as CSSProperties}>
        <BareBoard gold={met.map(i => OPPONENTS[i].c)} />
        {OPPONENTS.map(({ c, h, name }, i) => {
          const [x, y] = at(c, 0), gone = met.includes(i);
          return (
            <g key={name}>
              <Tower i={c} h={gone ? 1 : h} slim={0.62} tone="down" quiet={gone} onClick={gone ? undefined : () => move(i)} />
              <text x={x} y={y + B - h - 26} textAnchor="middle" className="pointer-events-none fill-white text-[23px] font-bold transition-opacity duration-300" opacity={gone ? 0 : 1}>{say(name)}</text>
            </g>
          );
        })}
        <g ref={rook} style={{ transform: last ? place(last.c, 0) : place(HOME, FRONT) }}>
          <ellipse rx="34" ry="17" fill="#060c1a" opacity=".45" />
          {[6, 4, 2].map(d => <Rook key={d} fill="#8E95A0" x={-37 + d} y={-92 - d * 0.5} width={74} height={100} />)}
          <Rook x={-37} y={-92} width={74} height={100} />
        </g>
      </svg>
      <figcaption className="mt-3 text-center">
        <div role="group" aria-label={say("Press an opponent and make your move.")} className="flex flex-wrap justify-center gap-2">
          {OPPONENTS.map(({ name }, i) => (
            <button key={name} type="button" aria-pressed={met.includes(i)} onClick={() => move(i)} className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white", met.includes(i) ? "border-[hsl(var(--gold))] text-[hsl(var(--gold))]" : "border-white/30 text-white hover:border-white")}>
              {met.includes(i) && <Check className="h-4 w-4" aria-hidden />}{say(name)}
            </button>
          ))}
        </div>
        <div aria-live="polite" className="mt-4 min-h-[6.5rem] text-balance text-lg leading-relaxed">
          {last
            ? <><p className="text-white/75"><b className="text-red-300">{say(last.name)}:</b> {say(last.says)}</p><p className="text-xl font-semibold"><b className="text-[hsl(var(--gold))]">{say("You")}:</b> {say(last.answer)}</p></>
            : <p className="text-white/80">{say("Press an opponent and make your move.")}</p>}
          {won && <p className="mt-1 flex flex-wrap items-center justify-center gap-x-3"><span>{say("Four moves, and the board is yours.")}</span><button type="button" onClick={() => { setWait(0); setMet([]); }} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 font-semibold underline underline-offset-4 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><RotateCcw className="h-4 w-4" aria-hidden />{say("Play again")}</button></p>}
        </div>
      </figcaption>
    </figure>
  );
}
