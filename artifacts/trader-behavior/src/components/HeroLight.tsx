import { useEffect, useRef, type CanvasHTMLAttributes, type ComponentProps, type CSSProperties, type RefObject } from "react";
import { cn } from "@/lib/utils";

export type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number, seconds: number, step: number) => void;
type Rgb = [number, number, number];

export const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
/** `k` of the way from one colour to another. */
export const mix = (a: Rgb, b: Rgb, k: number) => a.map((v, i) => v + (b[i] - v) * k) as Rgb;
export const css = (c: Rgb, alpha = 1) => `rgb(${c.map(Math.round).join(" ")} / ${alpha})`;
export const hex = (c: Rgb) => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
export const noMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A drawing that lives while it is `on` and in view. With `box` it is drawn in the units of that box. For someone who asked for less motion the clock stands still, and a change is there at once. */
export function LiveCanvas({ on, box, draw, ...props }: { on: boolean; box?: [number, number]; draw: Draw } & Omit<CanvasHTMLAttributes<HTMLCanvasElement>, "width" | "height">) {
  const ref = useRef<HTMLCanvasElement>(null), latest = useRef(draw);
  latest.current = draw;
  const [w, h] = box ?? [];
  useEffect(() => {
    const el = ref.current!, ctx = el.getContext("2d");
    if (!on || !ctx) return;
    const still = noMotion();
    let frame = 0, before = 0, clock = 0, sharp = 1;
    const fit = new ResizeObserver(() => { sharp = Math.min(devicePixelRatio, 2); el.width = el.clientWidth * sharp; el.height = el.clientHeight * sharp; });
    const tick = (now: number) => {
      const step = still ? 1 : Math.min((now - before) / 1000, 0.05);
      before = now; clock = still ? 2 : clock + step;
      const k = w ? el.width / w : sharp;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, el.width / k, el.height / k);
      latest.current(ctx, w ?? el.width / k, h ?? el.height / k, clock, step);
      frame = requestAnimationFrame(tick);
    };
    const seen = new IntersectionObserver(([e]) => { cancelAnimationFrame(frame); if (e.isIntersecting) frame = requestAnimationFrame(tick); });
    fit.observe(el); seen.observe(el);
    return () => { cancelAnimationFrame(frame); fit.disconnect(); seen.disconnect(); };
  }, [on, w, h]);
  return <canvas ref={ref} {...props} />;
}

/** The board under the blue first part of the landing page. The square under the mouse or the finger lights up in the colour of the moment and fades behind it,
    with its row and its column, the way a rook looks along the board. When nobody touches it, an unseen rook walks there by itself. */
export function StageLight({ mood, stage }: { mood: RefObject<string>; stage: RefObject<HTMLElement | null> }) {
  const s = useRef({ heat: new Float32Array(0), across: 0, color: rgb("#3f6fc4"), x: 0.7, y: 0.5, hand: null as [number, number] | null, idle: 0, walk: [4, 3], to: [8, 3], wait: 0, waves: [] as { x: number; y: number; r: number }[] });
  useEffect(() => {
    const el = stage.current!, at = (e: PointerEvent): [number, number] => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const move = (e: PointerEvent) => { s.current.hand = at(e); s.current.idle = 0; };
    const press = (e: PointerEvent) => { move(e); const [x, y] = at(e); if (!noMotion()) s.current.waves.push({ x, y, r: 0 }); };
    const gone = () => { s.current.hand = null; };
    el.addEventListener("pointermove", move); el.addEventListener("pointerdown", press); el.addEventListener("pointerleave", gone); el.addEventListener("pointercancel", gone);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerdown", press); el.removeEventListener("pointerleave", gone); el.removeEventListener("pointercancel", gone); };
  }, [stage]);
  const draw: Draw = (ctx, w, h, _, step) => {
    const q = s.current, size = w < 640 ? 52 : 96, across = Math.ceil(w / size), down = Math.ceil(h / size), still = step === 1;
    if (q.heat.length !== across * down || q.across !== across) { q.heat = new Float32Array(across * down); q.across = across; q.to = q.walk = [Math.floor(across * 0.6), Math.floor(down / 2)]; }
    const heat = (c: number, r: number, v: number) => { if (c >= 0 && r >= 0 && c < across && r < down) q.heat[r * across + c] = Math.max(q.heat[r * across + c], v); };
    q.color = mix(q.color, rgb(mood.current), 1 - Math.exp(-step * 2.6));
    q.idle += step;
    let spot: [number, number];
    if (q.hand && (q.idle < 4 || still)) {
      spot = q.hand;
      const c = Math.floor(spot[0] / size), r = Math.floor(spot[1] / size);
      for (let i = 0; i < across; i++) heat(i, r, 0.3 - Math.abs(i - c) * 0.03);
      for (let i = 0; i < down; i++) heat(c, i, 0.3 - Math.abs(i - r) * 0.03);
      heat(c, r, 1); q.walk = [c, r]; q.to = [c, r];
    } else {
      // The walk: straight along a row or a column, a short rest, then on.
      const [c, r] = q.walk, [tc, tr] = q.to, left = Math.abs(tc - c) + Math.abs(tr - r), go = Math.min(left, step * 5);
      if (still) q.walk = q.to;
      else if (left > 0.01) q.walk = [c + Math.sign(tc - c) * go, r + Math.sign(tr - r) * go];
      else if ((q.wait += step) > 0.9) { q.wait = 0; q.walk = [tc, tr]; q.to = tr !== r || Math.random() < 0.5 ? [Math.floor(Math.random() * across), tr] : [tc, Math.floor(Math.random() * down)]; }
      if (!still) heat(Math.round(q.walk[0]), Math.round(q.walk[1]), 0.75);
      spot = [(q.walk[0] + 0.5) * size, (q.walk[1] + 0.5) * size];
    }
    const near = 1 - Math.exp(-step * 5);
    q.x += (spot[0] / w - q.x) * near; q.y += (spot[1] / h - q.y) * near;
    q.waves = q.waves.filter(v => (v.r += step * 900) < 1500);

    // The whole stage takes a little of the colour, and more of it around the light.
    ctx.fillStyle = css(q.color, 0.16); ctx.fillRect(0, 0, w, h);
    for (const [x, y, r, a] of [[q.x * w, q.y * h, Math.max(w * 0.34, 260), 0.28], [w * 0.72, h * 0.55, Math.max(w * 0.42, 320), 0.26]]) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, css(q.color, a)); g.addColorStop(1, css(q.color, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    const fade = still ? 0 : Math.exp(-step * 1.5), light = mix(q.color, [255, 255, 255], 0.25);
    for (let r = 0; r < down; r++) for (let c = 0; c < across; c++) {
      const i = r * across + c, base = (r + c) % 2 ? 0.035 : 0;
      for (const v of q.waves) { const d = Math.hypot((c + 0.5) * size - v.x, (r + 0.5) * size - v.y); if (Math.abs(d - v.r) < size * 0.6) heat(c, r, 0.9 * (1 - v.r / 1500)); }
      if (base) { ctx.fillStyle = `rgb(255 255 255 / ${base})`; ctx.fillRect(c * size, r * size, size, size); }
      if (q.heat[i] > 0.01) { ctx.fillStyle = css(light, q.heat[i] * 0.25); ctx.fillRect(c * size, r * size, size, size); }
      q.heat[i] *= fade;
    }
  };
  return <LiveCanvas on draw={draw} aria-hidden className="stage-light pointer-events-none absolute inset-0 -z-10 h-full w-full" />;
}

/** Calls `next` every `ms` while the element is in view and nobody has taken over. */
export function useTurns(ref: RefObject<Element | null>, play: boolean, ms: number, next: () => void) {
  const latest = useRef(next);
  latest.current = next;
  useEffect(() => {
    if (!play) return;
    let timer = 0;
    const seen = new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting) timer = window.setInterval(() => latest.current(), ms); }, { threshold: 0.4 });
    seen.observe(ref.current!);
    return () => { clearInterval(timer); seen.disconnect(); };
  }, [ref, play, ms]);
}

/** A part of the page that stands on the living board, in the colour of its `mood`. */
export function Stage({ mood, className, children, ...props }: { mood: string } & ComponentProps<"section">) {
  const stage = useRef<HTMLElement>(null), color = useRef(mood);
  color.current = mood;
  return <section {...props} ref={stage} className={cn("stage dark relative isolate overflow-clip bg-brand text-white", className)} style={{ "--mood": mood } as CSSProperties}><StageLight mood={color} stage={stage} />{children}</section>;
}
