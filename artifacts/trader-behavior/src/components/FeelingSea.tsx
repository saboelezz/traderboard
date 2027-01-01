import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Check, HeartCrack, Hourglass, MoonStar, Rocket } from "lucide-react";
import { Chip, Chips, clamp, DEEP, DOWN, GOLD, HIGH, Told, total, Under, UP, WIDE, type FigureProps } from "@/components/FigureParts";
import { at, Money } from "@/components/HabitBoard";
import { css, hex, LiveCanvas, mix, rgb, type Draw } from "@/components/HeroLight";
import { boardRook, rookBox } from "@/components/Logo";
import { say } from "@/lib/say";

/** The first picture of the landing page: a month as a sea, and every square a trade. Each feeling stirs up its own trades. Calm it, and they come to rest. The trades are invented, and every amount is added up from them. */
const FEELINGS = [
  { by: "R", icon: HeartCrack, name: "Revenge", habit: "Bigger trades after a loss" },
  { by: "H", icon: Hourglass, name: "Hope", habit: "Holding losers too long" },
  { by: "E", icon: Rocket, name: "Excitement", habit: "Buying right after a jump" },
  { by: "T", icon: MoonStar, name: "Tiredness", habit: "Late-night trades" },
] as const;
/** Dollars won or lost on each square, and the place in FEELINGS of what was behind it, -1 for the plan. The back corner of the board comes first. */
export const TRADES = "40 55 -90R -60 30 -70H -150H -110H 35 -80R -190R -140R 45 60 -210H -130H 50 -120R -260R -170R -40 35 -90H 55 45 60 -95R 70 40 30 -60T -85T -70E 35 50 65 55 -25 45 -110T -130E -95E 40 80 70 50 -75T 60 -85E -60E 55 45 90 60 35 40 30 45 60 -30 75 50 65 80"
  .split(" ").map((s, i) => ({ net: parseInt(s), by: FEELINGS.findIndex(f => s.endsWith(f.by)), c: i % 8, r: i >> 3 }));
const FELT = TRADES.filter(t => t.by >= 0);
const swell = (c: number, r: number, t: number) => Math.sin(c * 0.9 + t * 1.9) * 20 + Math.sin(r * 1.15 - t * 1.35 + c * 0.35) * 18 + Math.sin((c + r) * 0.62 + t * 2.7) * 12;
const STORM = rgb("#cc3f4a"), CALM = rgb("#2f9fb0"), LIGHT_SQUARE = rgb("#4c6dae"), DARK_SQUARE = rgb("#28427c");
const SEA = TRADES.slice().sort((a, b) => a.c + a.r - b.c - b.r);
/** The sea stands higher than the still boards, so its lowest squares have room. */
export const LIFT = -36;
const DEPTH = 58;

/** The rook's picture, for a drawing that moves all the time. */
const rookPicture = Object.assign(new Image(), { src: boardRook }), ROOK_BOX = rookBox(0, 0, 84);
/** One square of the board as a block: the back corner of its top at x, y, and its sides `down` long. */
function paintBlock(ctx: CanvasRenderingContext2D, x: number, y: number, down: number, face: ReturnType<typeof rgb>) {
  const side = (to: number, dark: number) => { ctx.fillStyle = css(mix(face, DEEP, dark)); ctx.beginPath(); ctx.moveTo(x + to, y + 21); ctx.lineTo(x, y + 42); ctx.lineTo(x, y + 42 + down); ctx.lineTo(x + to, y + 21 + down); ctx.fill(); };
  side(-42, 0.45); side(42, 0.64);
  ctx.fillStyle = css(face); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 42, y + 21); ctx.lineTo(x, y + 42); ctx.lineTo(x - 42, y + 21); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgb(255 255 255 / .1)"; ctx.lineWidth = 0.8; ctx.stroke();
}
/** The rook standing with its foot at x, y. */
function paintRook(ctx: CanvasRenderingContext2D, x: number, y: number, tilt = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
  if (rookPicture.naturalWidth) ctx.drawImage(rookPicture, ROOK_BOX.x, ROOK_BOX.y, ROOK_BOX.width, ROOK_BOX.height);
  ctx.restore();
}

/** Follows `to` smoothly instead of jumping there. */
function useGlide(to: number) {
  const [now, setNow] = useState(to), value = useRef(to);
  useEffect(() => {
    let frame = 0, before = performance.now();
    const tick = (t: number) => {
      value.current += (to - value.current) * (1 - Math.exp((before - t) / 250)); before = t;
      const done = Math.abs(to - value.current) < 1;
      if (done) value.current = to;
      setNow(Math.round(value.current / 5) * 5);
      if (!done) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return now;
}

export function FeelingSea({ on, live, play, onMood }: FigureProps) {
  const [calm, setCalm] = useState<number[]>([]), [home, setHome] = useState<[number, number]>([4, 4]);
  useEffect(() => {
    if (!on || !play) return;
    let i = 0; setCalm([]); setHome([4, 4]);
    const next = setInterval(() => { if (i < FEELINGS.length) { const n = i++; setCalm(c => [...c, n]); } }, 2600);
    return () => clearInterval(next);
  }, [on, play]);
  const press = (f: number) => setCalm(c => c.includes(f) ? c.filter(x => x !== f) : [...c, f]);
  // `storm`: how strongly each feeling stirs the sea. It lies still for a moment before it rises. `time`: a storm runs faster than a calm sea, and stands still for someone who asked for less motion.
  const sea = useRef({ c: 4, r: 4, tilt: 0, storm: FEELINGS.map(() => 0), told: -1, time: 2, since: 0 }), finger = useRef<[number, number] | null>(null);
  useEffect(() => { if (on) Object.assign(sea.current, { told: -1, since: 0, storm: FEELINGS.map(() => 0) }); }, [on]);
  const square = (e: MouseEvent<HTMLCanvasElement>): [number, number] => {
    const b = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width * WIDE - at(0, 0)[0]) / 42, y = ((e.clientY - b.top) / b.height * HIGH - LIFT - at(0, 0)[1]) / 21;
    return [(x + y) / 2 - 0.5, (y - x) / 2 - 0.5];
  };
  const draw: Draw = (ctx, _, __, ___, step, quiet) => {
    const q = sea.current, k = 1 - Math.exp(-step * 7);
    if ((q.since += step) > 0.6) q.storm = q.storm.map((v, f) => v + (+!calm.includes(f) - v) * (1 - Math.exp(-step * 2.4)));
    const still = 1 - q.storm.reduce((a, b) => a + b) / FEELINGS.length, t = q.time += quiet ? 0 : step * (1.9 - still * 1.1);
    if (on && Math.abs(still - q.told) > 0.003) { q.told = still; onMood(hex(mix(STORM, CALM, still))); }
    // As in chess the rook goes along one line, then along the other.
    if (Math.abs(home[0] - q.c) > 0.02) q.c += (home[0] - q.c) * k; else { q.c = home[0]; q.r += (home[1] - q.r) * k; }
    const high = (c: number, r: number) => {
      const near = clamp(1.25 - Math.hypot(c - q.c, r - q.r) / (1.5 + still * 3.1), 0, 1), f = finger.current;
      const rough = FELT.reduce((all, s) => all + q.storm[s.by] * s.net / -200 * Math.exp(-((c - s.c) ** 2 + (r - s.r) ** 2) / 1.6), 0);
      return Math.max(swell(c, r, t) * (0.5 + 1.25 * Math.min(rough, 1)) * (1 - still * near * near * (3 - 2 * near)), -DEPTH) + (f ? 26 * Math.exp(-((c - f[0]) ** 2 + (r - f[1]) ** 2) / 1.6) : 0);
    };
    for (const { c, r, net, by } of SEA) {
      const [x, y0] = at(c, r), h = high(c, r), wave = clamp(Math.abs(h) / 34, 0, 1), strong = by < 0 ? 0.12 + 0.5 * wave : (0.55 + 0.4 * wave) * q.storm[by];
      const mine = clamp(1 - Math.hypot(c - q.c, r - q.r) * 1.6, 0, 1) * still;
      paintBlock(ctx, x, y0 + LIFT - h, Math.max(DEPTH + h, 0), mix(mix((c + r) % 2 ? DARK_SQUARE : LIGHT_SQUARE, net < 0 ? DOWN : UP, strong), GOLD, mine));
      if (c === Math.round(q.c) && r === Math.round(q.r)) {
        const [rx, ry] = at(q.c, q.r), lean = (high(q.c - 1, q.r + 1) - high(q.c + 1, q.r - 1)) / 90;
        q.tilt += (lean - q.tilt) * k;
        paintRook(ctx, rx, ry + 21 + LIFT - high(q.c, q.r), q.tilt);
      }
    }
  };
  const left = total(TRADES.filter(t => !calm.includes(t.by))), shown = useGlide(left);
  const took = (list: typeof FELT) => <>{say("{n} trades took", { n: list.length })} <Money n={total(list)} said />.</>;
  const still = <><b className="text-white">{say("The market swings. You stand.")}</b> {took(FELT)} {say("Without them, this account would be")} <Money n={total(TRADES.filter(t => t.by < 0))} said /> {say("ahead")}.</>;
  return (
    <figure className="min-w-0">
      <div className="relative">
        <LiveCanvas on={live} box={[WIDE, HIGH]} draw={draw} role="img" aria-label={say("A chessboard that moves like the sea, with your rook on it. The calmer you are, the steadier it stands.")} className="habit-board block w-full cursor-pointer touch-pan-y" style={{ aspectRatio: `${WIDE} / ${HIGH}` }}
          onPointerMove={e => { finger.current = square(e); }} onPointerLeave={() => { finger.current = null; }} onPointerCancel={() => { finger.current = null; }}
          onClick={e => { const [c, r] = square(e).map(v => clamp(Math.round(v), 0, 7)), { by } = TRADES[r * 8 + c]; if (by >= 0 && !calm.includes(by)) press(by); else setHome([c, r]); }} />
        <p className="pointer-events-none absolute start-0 top-3 text-sm sm:top-0 sm:text-base">{say("Result")}<span className="block font-name text-3xl leading-tight sm:text-5xl"><Money n={shown} /></span></p>
      </div>
      <Under>
        <Chips label={say("Press a feeling to calm it.")}>
          {FEELINGS.map(({ by, icon: Icon, name }, i) => <Chip key={by} on={calm.includes(i)} onClick={() => press(i)}>{calm.includes(i) ? <Check aria-hidden /> : <Icon aria-hidden />}{say(name)}</Chip>)}
        </Chips>
        <Told at={calm.join()} most={still}>
          {!calm.length ? <>{say("64 example trades, one on each square. Together they lost")} <Money n={left} said />. {say("Press a feeling to calm it.")}</>
            : calm.length < FEELINGS.length ? <><b className="text-white">{say(FEELINGS[calm[calm.length - 1]].habit)}.</b> {took(FELT.filter(t => t.by === calm[calm.length - 1]))}</>
            : still}
        </Told>
      </Under>
    </figure>
  );
}
