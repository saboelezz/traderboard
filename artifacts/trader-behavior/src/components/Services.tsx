import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, BookOpen, HeartPulse, Inbox, NotebookPen, Target, Wallet } from "lucide-react";
import { noMotion, Stage, useTurns } from "@/components/HeroLight";
import { Rook } from "@/components/Logo";
import { MARK, type Mark } from "@/components/VolumeBoard";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

const base = import.meta.env.BASE_URL.replace(/\/$/, "");

const turn = (i: number) => ({ "--i": i }) as CSSProperties;
/** One small example for each service, in the same order. It plays when the rook arrives (index.css: .sv-from, .sv-rise, .sv-draw, .sv-dim). */
const GLIMPSES = [
  // Six places come together as one.
  <>{[[-14, -8], [30, -14], [60, 4], [-10, 12], [34, 16], [66, 10]].map(([x, y], i) => <rect key={i} x={(i % 3) * 25} y={6 + Math.floor(i / 3) * 25} width="22" height="22" rx="3" className={`ac-${i} sv-from fill-(--l)`} style={{ ...turn(i), "--x": `${x}px`, "--y": `${y}px` } as CSSProperties} />)}</>,
  // What came in, and what stays after the costs.
  <><text y="24" className="sv-rise fill-white text-[25px] font-bold">$ 380</text><text x="120" y="24" textAnchor="end" className="fill-white/80 text-[14px] line-through">$ 1,000</text>
    {[[0, 45, "#e9c46a"], [47, 49, "#f07a6e"], [98, 12, "#f39a63"], [112, 8, "#e37f9d"]].map(([x, w, fill], i) => <rect key={i} x={x} y="36" width={w} height="16" rx="2" fill={String(fill)} className={i ? "sv-dim" : undefined} style={turn(i)} />)}</>,
  // What each feeling cost.
  <>{[46, 24, 31, 14].map((h, i) => <rect key={i} x={i * 15} y={52 - h} width="12" height={h} rx="2" fill="#ff9a8f" className="sv-rise" style={turn(i)} />)}<text x="64" y="50" className="fill-white text-[15px] font-bold">−$ 1,145</text></>,
  // The price walks out of the plan.
  <><path d="M1 4h72v48H1z" fill="#e9c46a" fillOpacity=".16" stroke="#e9c46a" strokeWidth="1.5" strokeDasharray="4 4" /><path d="M6 40q8-14 15-6t14-8 14 6 24-8q14-4 26-13" pathLength="1" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" className="sv-draw" /><circle cx="101" cy="11" r="8" fill="#ff7d70" stroke="#fff" strokeWidth="2" className="sv-rise" style={turn(6)} /></>,
  // Each trade with its mark.
  <>{(["!!", "??", "?", "!"] as Mark[]).map((mark, i) => <g key={mark} className="sv-rise" style={turn(i * 1.5)}><circle cx={15 + i * 30} cy="34" r="13" fill={MARK[mark][0]} stroke="#fff" strokeWidth="2" /><text x={15 + i * 30} y="39.5" textAnchor="middle" fill={MARK[mark][1]} className="text-[15px] font-bold">{mark}</text></g>)}</>,
  // The library.
  <>{["#e9c46a", "#6fb1ec", "#f1ede3", "#a78be6", "#5cc0c4", "#e38bbb"].map((fill, i) => <rect key={fill} x={i * 9.5} y={[8, 14, 4, 11, 16, 7][i]} width="8" height={[44, 38, 48, 41, 36, 45][i]} rx="1.5" fill={fill} className="sv-rise" style={turn(i)} />)}<text x="62" y="50" className="fill-white text-[17px] font-bold">1,300+</text></>,
];
const TINTS = ["#4a90d9", "#1f9d78", "#c9404c", "#7d55cf", "#2b8fae", "#f0682c"];

/** What TraderBoard does, as the squares of a chessboard. A rook visits them one by one, or the one under the mouse or the finger: its example plays, and the whole board takes its colour. Each square leads to the place that shows it. */
export function Services() {
  const [at, setAt] = useState(0), [play, setPlay] = useState(() => !noMotion());
  const board = useRef<HTMLUListElement>(null), rook = useRef<HTMLSpanElement>(null);
  const services = [
    [Inbox, say("All your trades in one place"), say("Connect an exchange with a read-only key, or bring a file from MetaTrader."), `${base}/what-you-get#everything`],
    [Wallet, say("Your real result"), say("What you keep after fees, funding and your own costs, in your own currency."), `${base}/what-you-get#tab-result`],
    [HeartPulse, say("Your feelings, in numbers"), say("What revenge, hope and hurry did to your trades, and what they cost you."), `${base}/what-you-get#review`],
    [Target, say("Your own strategy, remembered"), say("Choose your rules. We remind you kindly when a trade drifts from them."), `${base}/what-you-get#strategies`],
    [NotebookPen, say("A review ready for you"), say("What went well this week or month, and what to work on next."), `${base}/what-you-get#tab-review`],
    [BookOpen, say("Built on research"), say("The habits we measure come from published studies. The library holds more than 1,300 works."), `${base}/library`],
  ] as const;

  /** Puts the rook on its square. It goes as a rook does: along, then up or down. */
  const settle = useCallback((glide: boolean) => {
    const to = board.current?.children[at] as HTMLElement | undefined, el = rook.current;
    if (!to || !el) return;
    const x = to.offsetLeft + (document.dir === "rtl" ? 0 : to.offsetWidth - el.offsetWidth), y = to.offsetTop + to.offsetHeight - el.offsetHeight;
    const now = new DOMMatrix(getComputedStyle(el).transform), end = `translate(${x}px, ${y}px)`;
    if (glide && !noMotion()) el.animate([{ transform: `translate(${now.e}px, ${now.f}px)`, easing: "ease-in-out" }, { transform: `translate(${x}px, ${now.f}px)`, easing: "ease-in-out" }, { transform: end }], 700);
    el.style.transform = end;
  }, [at]);
  useEffect(() => settle(true), [settle]);
  useEffect(() => { const fit = new ResizeObserver(() => settle(false)); fit.observe(board.current!); return () => fit.disconnect(); }, [settle]);
  useTurns(board, play, 2800, () => setAt(i => (i + 1) % 6));
  const visit = (i: number) => { setPlay(false); setAt(i); };

  return (
    <Stage id="services" mood={TINTS[at]} className="sm:px-8 sm:py-28">
      <div className="relative mx-auto flex max-w-[80rem] flex-col overflow-hidden sm:rounded-3xl">
        <ul ref={board} className="grid grid-cols-2 lg:grid-cols-4 lg:grid-rows-[repeat(2,minmax(20rem,auto))]">
          {services.map(([Icon, name, text, to], i) => {
            // Two squares in a row on a phone. On a computer the heading takes the first two of eight.
            const phone = (i + (i >> 1)) % 2 === 0, wide = i < 2 ? i === 0 : i % 2 === 1;
            return (
              <li key={name} className={cn("flex", i === 0 && "lg:col-start-3")}>
                <a href={to} onPointerEnter={e => { if (e.pointerType === "mouse") visit(i); }} onPointerDown={() => visit(i)} onFocus={() => visit(i)} aria-current={i === at || undefined} style={{ "--tint": TINTS[i] } as CSSProperties}
                  className={cn("sv-square flex w-full flex-col p-4 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#e0c485] sm:p-7", phone ? "max-lg:sv-dark" : "max-lg:sv-light", wide ? "lg:sv-dark" : "lg:sv-light")}>
                  <Icon className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden />
                  <h3 className="mt-4 text-balance font-name text-[1.35rem] font-bold leading-tight sm:text-2xl">{name}</h3>
                  <p className="mt-2 text-[0.95rem] leading-snug text-white/90 sm:text-base sm:leading-relaxed">{text}</p>
                  <ArrowRight className="absolute end-4 top-4 h-5 w-5 rtl:-scale-x-100 sm:end-7 sm:top-7" aria-hidden />
                  <span className="mt-auto pe-14 pt-6 sm:pe-16"><svg viewBox="0 0 122 56" direction="ltr" aria-hidden className="block w-full max-w-[9rem] overflow-visible">{GLIMPSES[i]}</svg></span>
                </a>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-col justify-center px-5 pb-14 pt-10 max-lg:order-first sm:px-7 lg:absolute lg:inset-y-0 lg:start-0 lg:h-1/2 lg:w-1/2 lg:ps-0 lg:pt-0">
          <h2 className="max-w-[14ch] text-balance font-name text-4xl font-bold leading-[1.08] sm:text-5xl lg:text-6xl">{say("What TraderBoard does for you")}</h2>
          <p className="mt-5 max-w-[42ch] text-lg leading-relaxed text-white/90">{say("Your trades already hold the answers. We put them on one board, in plain words.")}</p>
          <p className="mt-3 text-sm text-white/90">{say("The amounts here are examples.")}</p>
        </div>
        <span ref={rook} aria-hidden className="pointer-events-none absolute left-0 top-0 block p-4 sm:p-6"><Rook fill="hsl(42 60% 62%)" stroke="#0f1c37" strokeWidth={0.9} strokeLinejoin="round" overflow="visible" width={44} height={59} className="drop-shadow-[0_6px_6px_rgb(5_10_24/.45)]" /></span>
      </div>
    </Stage>
  );
}
