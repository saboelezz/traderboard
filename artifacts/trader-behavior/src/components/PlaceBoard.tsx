import { useRef, useState } from "react";
import { Lead, OrNews, StartOrLook } from "@/components/Front";
import { Stage, useTurns } from "@/components/HeroLight";
import { Rook } from "@/components/Logo";
import { noMotion } from "@/lib/motion";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** Half a square across and down, on a board of ten by ten: one square for each place of the opening. */
const N = 10, A = 34, B = 17, MID = N * A + 8, TOP = 62, FOOT = TOP + 2 * N * B;
const spot = ([c, r]: Square) => [MID + (c - r) * A, TOP + (c + r + 1) * B] as const;
type Square = readonly [number, number];
/** Where three friends sit: to your right, to your left and before you, or on the next free squares at the edge. */
const BESIDE = [[1, -1], [-1, 1], [1, 1], [-1, -1], [1, 0], [0, 1], [-1, 0], [0, -1]] as const;
const inside = ([c, r]: Square) => c >= 0 && r >= 0 && c < N && r < N;
const SEATS: Square[] = [[4, 5], [7, 2], [2, 7], [8, 8], [5, 3], [1, 2]], MOODS = ["#3f6fc4", "#1f9d78", "#7d55cf", "#c93f7c", "#2b8fae", "#f0682c"];

/** The close of the landing page: the opening has 100 places (BETA_PLACES on the server), and each member can give three friends one. Press a square, and your rook sits there with its friends around it. It shows no real places, and keeps none.
    The two days are the owner's promise. When all places are taken, these words have to change. */
export function PlaceBoard() {
  const [seat, setSeat] = useState(SEATS[0]), [turn, setTurn] = useState(0), [play, setPlay] = useState(() => !noMotion());
  const board = useRef<SVGSVGElement>(null);
  const sit = (to: Square) => { if (inside(to)) { setSeat(to); setTurn(turn + 1); } };
  useTurns(board, play, 3200, () => sit(SEATS[(turn + 1) % SEATS.length]));
  const take = (to: Square) => { setPlay(false); sit(to); };
  const friends = BESIDE.map(([c, r]) => [seat[0] + c, seat[1] + r] as const).filter(inside).slice(0, 3);
  const steps = [
    [say("Join the list"), say("It’s free, and no card is needed.")],
    [say("Get your place"), say("We’ll email you within two days.")],
    [say("See your first answers"), say("You can also give three friends a place.")],
  ];
  return (
    <Stage id="join" mood={MOODS[turn % MOODS.length]} className="py-20 sm:py-28">
      <div className="mx-auto grid w-full max-w-[84rem] grid-cols-[minmax(0,1fr)] items-center gap-x-14 gap-y-8 px-5 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[1fr_auto]">
        {/* On a phone the button comes right after the words, before the board. */}
        <div className="lg:self-end">
          <h2 className="max-w-[16ch] text-balance font-name text-4xl font-bold leading-[1.08] sm:text-5xl lg:text-6xl">{say("Be one of the first 100.")}</h2>
          <Lead>{say("See what your own trades can teach you, free during the beta, and help shape what comes next.")}</Lead>
          <StartOrLook className="mt-7" />
        </div>
        <figure className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <svg ref={board} viewBox={`0 0 ${2 * MID} ${FOOT + 20}`} direction="ltr" role="application" tabIndex={0} aria-label={say("A board of 100 squares. The arrow keys move your rook, and three friends sit around it.")}
            onKeyDown={e => { const by = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (by) { e.preventDefault(); take([seat[0] + by[0], seat[1] + by[1]]); } }}
            className="habit-board place-board block h-auto w-full overflow-visible rounded-xl outline-none! focus-visible:ring-2 focus-visible:ring-white">
            <path d={`M${MID - N * A} ${TOP + N * B}L${MID} ${FOOT}L${MID + N * A} ${TOP + N * B}v14L${MID} ${FOOT + 14}L${MID - N * A} ${TOP + N * B + 14}z`} className="hb-slab" />
            {Array.from({ length: N * N }, (_, i) => {
              const at = [i % N, Math.floor(i / N)] as const, [x, y] = spot(at), is = (s: Square) => s[0] === at[0] && s[1] === at[1];
              return <path key={i} d={`M${x} ${y - B}l${A} ${B}l${-A} ${B}l${-A} ${-B}z`} onClick={() => take(at)} className={cn("pb-square cursor-pointer", is(seat) ? "hb-won" : friends.some(is) ? "pb-friend" : (at[0] + at[1]) % 2 ? "hb-dark" : "hb-light")} />;
            })}
            <path d={`M${MID - N * A} ${TOP + N * B}L${MID} ${FOOT}L${MID + N * A} ${TOP + N * B}L${MID} ${TOP}z`} className="hb-rim pointer-events-none" />
            {[seat, ...friends].map((s, i) => ({ s, i, at: spot(s) })).sort((a, b) => a.at[1] - b.at[1]).map(({ i, at: [x, y] }) => {
              const w = i ? 38 : 60;
              return (
                <g key={`${turn}-${i}`} className="pb-sit pointer-events-none" style={{ animationDelay: `${i && 0.25 + i * 0.13}s` }}>
                  <Rook gold={i > 0} x={x} y={y} width={w} />
                </g>
              );
            })}
          </svg>
          <figcaption className="mt-3 text-center leading-relaxed text-white/90">{say("Press a square to try a seat. Your friends sit down beside you.")}</figcaption>
        </figure>
        <div className="lg:col-start-1 lg:row-start-2 lg:self-start">
          <ol className="space-y-5">
            {steps.map(([name, text], i) => (
              <li key={name} className="flex items-start gap-4">
                <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#e0c485] text-lg font-bold tabular-nums text-brand">{i + 1}</span>
                <span><span className="block font-name text-2xl font-bold leading-snug">{name}</span><span className="block text-lg leading-relaxed text-white/90">{text}</span></span>
              </li>
            ))}
          </ol>
          <OrNews className="mt-9" />
        </div>
      </div>
    </Stage>
  );
}
