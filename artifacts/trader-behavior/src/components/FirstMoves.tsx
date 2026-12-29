import { useRef, useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { A, at, B, BareBoard, BOARD_BOX } from "@/components/HabitBoard";
import { noMotion, Stage } from "@/components/HeroLight";
import { Rook } from "@/components/Logo";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** The rook's first square, and the one each move ends on: column and row. Every move is one straight line. */
const PATH = [[1, 7], [1, 4], [4, 4], [4, 2], [6, 2], [6, 0]] as const;
const MOODS = ["#3f6fc4", "#1f9d78", "#4a90d9", "#7d55cf", "#c93f7c", "#3c47b0"];
const place = ([c, r]: readonly [number, number]) => { const [x, y] = at(c, r); return `translate(${x}px, ${y + B}px)`; };

/** Five habits for someone new to trading, played as the opening of a game: each one moves the rook a line further, turns its square to gold and gives the living board its colour. Habits only, never what to buy. */
export function FirstMoves() {
  const [move, setMove] = useState(0), rook = useRef<SVGGElement>(null);
  const moves = [
    [say("Start small"), say("Choose a size that lets you sleep well. You can always grow later."), say("TraderBoard shows you when a trade is much bigger than your usual.")],
    [say("Know your exit before you enter"), say("Write down where you leave, for a loss and for a gain, while you’re still calm."), say("TraderBoard keeps your limits beside you, and reminds you kindly.")],
    [say("Stay with one strategy"), say("Give one simple plan some time before you try another."), say("TraderBoard explains each strategy in plain words, with the books behind it.")],
    [say("Name the feeling"), say("One honest word a day is enough: calm, tired, in a hurry."), say("TraderBoard asks you in a short check-in, and shows it beside your results.")],
    [say("Rest after a loss"), say("The market will be there tomorrow. Come back with a clear head."), say("TraderBoard shows what your trades right after a loss did.")],
  ];
  const go = (to: number) => {
    const on = to > move ? PATH.slice(move, to + 1) : PATH.slice(to, move + 1).reverse();
    rook.current?.animate(on.map(p => ({ transform: place(p), easing: "ease-in-out" })), noMotion() ? 0 : (on.length - 1) * 420);
    setMove(to);
  };
  const last = move === moves.length;
  return (
    <Stage id="first-moves" mood={MOODS[move]} className="py-20 sm:py-28">
      <div className="mx-auto w-full max-w-[84rem] px-5 sm:px-8">
        <h2 className="max-w-[20ch] text-balance font-name text-4xl font-bold leading-[1.08] sm:text-5xl lg:text-6xl">{say("New to trading? Five calm first moves.")}</h2>
        <p className="mt-5 max-w-[56ch] text-lg leading-relaxed text-white/90">{say("Good traders begin with good habits. Press a move, and your rook plays it.")}</p>
        <div className="mt-8 grid items-start gap-x-16 gap-y-2 lg:mt-12 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)]">
          <div className="fm-hold sticky top-[4.75rem] z-10 -mx-5 px-5 pb-6 sm:-mx-8 sm:px-8 lg:top-28 lg:mx-0 lg:px-0">
            <svg viewBox={BOARD_BOX} direction="ltr" role="img" aria-label={say("A chessboard with your rook. Each good habit moves it one line further.")} className="habit-board fm-board mx-auto block h-auto w-full max-lg:max-w-[19rem]">
              <BareBoard gold={PATH.slice(1, move + 1).map(([c, r]) => r * 8 + c)} />
              {PATH.slice(1).map((p, i) => (
                <g key={i} onClick={() => go(i + 1)} className="cursor-pointer" style={{ transform: place(p) }}>
                  <path d={`M0 ${-B}L${A} 0L0 ${B}L${-A} 0z`} fill="transparent" className={cn(i === move && "fm-next")} />
                  <text y="9" textAnchor="middle" className={cn("text-[24px] font-bold tabular-nums transition-[fill] duration-500", i < move ? "fill-brand" : "fill-white")}>{i + 1}</text>
                </g>
              ))}
              <g ref={rook} style={{ transform: place(PATH[move]) }}>
                <ellipse rx="34" ry="17" fill="#050b1a" opacity=".45" />
                {[6, 4, 2].map(d => <Rook key={d} fill="#a9a290" x={-37 + d} y={-92 - d * 0.5} width={74} height={100} />)}
                <Rook fill="#f1ede3" x={-37} y={-92} width={74} height={100} />
              </g>
            </svg>
          </div>
          <div>
            <ol className="divide-y divide-white/15 border-y border-white/15">
              {moves.map(([name, text, help], i) => (
                <li key={name}>
                  <button type="button" aria-expanded={move === i + 1} onClick={() => go(i + 1)} className="flex w-full items-start gap-4 rounded-lg py-5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                    <span className={cn("mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-lg font-bold tabular-nums transition-colors duration-500", i < move ? "bg-[#e0c485] text-brand" : "bg-white/15 text-white")}>{i + 1}</span>
                    <span className="min-w-0">
                      <span className="block font-name text-2xl font-bold leading-snug">{name}</span>
                      <span className="mt-1 block text-lg leading-relaxed text-white/90">{text}</span>
                      {move === i + 1 && <span className="fm-help mt-3 block rounded-xl px-4 py-3 leading-relaxed text-white">{help}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <button type="button" onClick={() => go(last ? 0 : move + 1)} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-brand-cream px-6 font-semibold text-brand transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand">
                {last ? <><RotateCcw className="h-4 w-4" aria-hidden />{say("Play again")}</> : <>{say("Next move")}<ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden /></>}
              </button>
              <p className="text-sm text-white/90">{say("Habits only. We never tell you what to buy or sell.")}</p>
            </div>
          </div>
        </div>
      </div>
    </Stage>
  );
}
