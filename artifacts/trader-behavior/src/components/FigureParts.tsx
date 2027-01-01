import type { ReactNode } from "react";
import { BOARD_BOX } from "@/components/HabitBoard";
import { rgb } from "@/components/HeroLight";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** What the living figures of the landing page's first part share (FeelingSea.tsx, HeroFigures.tsx). */
export const [, , WIDE, HIGH] = BOARD_BOX.split(" ").map(Number);
export const CX = WIDE / 2, DEEP = rgb("#091127"), UP = rgb("#5fe0ab"), DOWN = rgb("#f07a6e"), GOLD = rgb("#e0c485");
export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
export const total = (list: readonly { net: number }[]) => list.reduce((sum, t) => sum + t.net, 0);

/** What a figure is told. `on`: it is the one shown. `live`: it is drawn, also while it fades away. `play`: it may go on by itself. `onMood` colours the light around it. */
export interface FigureProps { on: boolean; live: boolean; play: boolean; onMood: (color: string) => void }

export const Under = ({ children }: { children: ReactNode }) => <figcaption className="mt-2 space-y-3">{children}</figcaption>;
/** `at` changes with what is told, so the new words fade in. `most`: the longest words that come to stand here. Their room is kept from the start, so the page below never moves. */
export const Told = ({ at, most, children }: { at?: string | number; most?: ReactNode; children: ReactNode }) => (
  <div className="grid min-h-13 text-balance text-center leading-relaxed text-white/90 *:[grid-area:1/1]">{most && <p aria-hidden className="invisible">{most}</p>}<p aria-live="polite"><span key={at} className="hero-soft">{children}</span></p></div>
);
export const Chips = ({ label, children }: { label?: string; children: ReactNode }) => <div role="group" aria-label={label} className="flex flex-wrap justify-center gap-2">{children}</div>;
export const Chip = ({ on, onClick, children }: { on?: boolean; onClick?: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors duration-500 max-[339px]:gap-1.5 max-[339px]:px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white [&_svg]:h-4 [&_svg]:w-4", on ? "border-brand-cream bg-brand-cream text-brand" : "border-white/25 text-white hover:border-white/60")}>{children}</button>
);

export const PLACES = ["Binance", "Bybit", "OKX", "KuCoin", "Bitget", "MetaTrader"] as const;
/** The room of the tallest figure, kept from the start: the others come a moment later, and nothing on the page moves when they do. */
export const Room = () => (
  <div aria-hidden inert className="invisible min-w-0 [grid-area:1/1]">
    <div style={{ aspectRatio: `${WIDE} / ${HIGH}` }} />
    <Under><Chips>{PLACES.map(name => <Chip key={name}><span className="ac-dot" />{name}</Chip>)}</Chips><Told><b>{say("Example trades on your board: {n}", { n: 64 })}.</b> {say("Press a place to bring its trades.")}</Told></Under>
  </div>
);
