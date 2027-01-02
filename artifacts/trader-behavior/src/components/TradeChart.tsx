import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { CandlestickChart, LineChart, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { Amount } from "@/components/Amount";
import { tinted, withMinus } from "@/lib/currency";
import { say, spanText, when, percent } from "@/lib/say";
import { SIZES, afterClose, heldAt, marks, priceTicks, resultAt, sizeFor, timeTicks, within, type Candle, type ChartData, type Mark, type TickKind, type View } from "@/lib/trade-chart";
import { cn } from "@/lib/utils";

/**
 * The price around one trade, on its own page and small on the Open Trades page: candles, every buy and sell, the average entry as it moved, the best and
 * worst point, and under it the trade's own result over time. Drag across it to zoom in: finer candles load by themselves.
 * It describes a finished or open trade and gives no signal.
 */
const RIGHT = 74, TOP = 14, AXIS = 22, GAP = 22, RESULT = 104, MAP = 46, LEFT = 4;
const digits = (p: number) => (p >= 1000 ? 1 : p >= 10 ? 2 : p >= 1 ? 4 : Math.min(8, 3 - Math.floor(Math.log10(Math.max(p, 1e-9)))));
const price = (p: number) => p.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: digits(p) });
const amount = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: 6 });
const LAYERS = { fills: "Buys and sells", average: "Average entry", points: "Best and low point", shade: "Ahead or behind" } as const;
type Layer = keyof typeof LAYERS;
interface Look { style: "candles" | "line"; off: Layer[] }
const STORE = "tb_trade_chart";
const savedLook = (): Look => {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "") as Look;
    if ((v.style === "candles" || v.style === "line") && Array.isArray(v.off)) return v;
  } catch { /* first visit */ }
  return { style: "candles", off: [] };
};
const tickLabel = (at: number, kind: TickKind) => when(at, kind === "time" ? { hour: "2-digit", minute: "2-digit" } : kind === "day" ? { month: "short", day: "numeric" } : kind === "month" ? { month: "short" } : { year: "numeric" });

/** Where everything sits for the part shown. */
function useScene(d: ChartData, candles: Candle[], step: number, view: View, width: number, height: number, rate: number, result = RESULT) {
  return useMemo(() => {
    const right = width - RIGHT, closed = d.closeAt ?? d.end, last = d.exit ?? (d.closeAt == null ? d.candles[d.candles.length - 1].c : null);
    const x = (t: number) => LEFT + ((t - view.from) / (view.to - view.from)) * (right - LEFT);
    const at = (px: number) => view.from + ((px - LEFT) / (right - LEFT)) * (view.to - view.from);
    const shown = candles.filter(c => c.t + step > view.from && c.t < view.to);
    const whole = view.to - view.from > (d.end - d.start) * 0.98;
    const values = shown.flatMap(c => [c.h, c.l]);
    for (const h of d.held) if (h.at >= view.from && h.at <= view.to && h.size) values.push(h.price);
    if (whole) values.push(d.entry, ...(last != null ? [last] : []));
    let low = Math.min(...values), high = Math.max(...values);
    const pad = (high - low) * 0.07 || high * 0.001;
    low -= pad; high += pad;
    const y = (p: number) => TOP + ((high - p) / (high - low)) * (height - TOP);
    const priceAt = (py: number) => high - ((py - TOP) / (height - TOP)) * (high - low);
    // The result at each candle's close, and at every buy and sell, while the trade was open.
    const line: { at: number; v: number }[] = [];
    for (const c of shown) {
      const t = Math.min(c.t + step, closed), v = t >= d.openAt && c.t < closed ? resultAt(d.held, t, c.c, d.long) : null;
      if (v != null) line.push({ at: t, v: v * rate });
    }
    const results = [0, ...line.map(p => p.v)];
    const rLow = Math.min(...results), rHigh = Math.max(...results), rPad = (rHigh - rLow) * 0.12 || 1;
    const base = height + (result && GAP), ry = (v: number) => base + ((rHigh + rPad - v) / (rHigh - rLow + 2 * rPad)) * result;
    return { last, result, bottom: base + result, right, x, at, y, priceAt, shown, step, line, ry, base, rLow, rHigh, closed, low, high, bar: Math.max(1, ((right - LEFT) * step) / (view.to - view.from) - (step * 0.28 * (right - LEFT)) / (view.to - view.from)) };
  }, [d, candles, step, view, width, height, rate, result]);
}
type Scene = ReturnType<typeof useScene>;

/** The space between the price line and the average entry, as two outlines: where the trade was ahead and where it was behind. */
function between(s: Scene, d: ChartData): { ahead: string; behind: string } {
  const out = { ahead: "", behind: "" }, { shown, step, x, y } = s;
  for (let i = 1; i < shown.length; i++) {
    const p = shown[i - 1], c = shown[i], t1 = p.t + step / 2, t2 = c.t + step / 2;
    const a = Math.max(t1, d.openAt), b = Math.min(t2, s.closed);
    const h = b > a ? heldAt(d.held, (a + b) / 2) : null;
    if (!h?.size) continue;
    const at = (t: number) => p.c + ((c.c - p.c) * (t - t1)) / (t2 - t1), e = h.price, va = at(a), vb = at(b);
    const cross = a + ((b - a) * (e - va)) / (vb - va || 1);
    const parts = (va - e) * (vb - e) < 0 ? [[a, va, cross, e], [cross, e, b, vb]] : [[a, va, b, vb]];
    for (const [t, v, u, w] of parts) out[(v + w) / 2 >= e === d.long ? "ahead" : "behind"] += `M${x(t).toFixed(1)} ${y(e).toFixed(1)}V${y(v).toFixed(1)}L${x(u).toFixed(1)} ${y(w).toFixed(1)}V${y(e).toFixed(1)}Z`;
  }
  return out;
}

/** A price or time on its axis, on a small solid tag. */
const Tag = ({ x, y, w, text, tone }: { x: number; y: number; w: number; text: string; tone: string }) => (
  <g className={tone}><rect x={x} y={y - 9} width={w} height={18} rx={4} className="fill-current" /><text x={x + w / 2} y={y + 4} textAnchor="middle" className="fill-background text-[11px] font-semibold tabular-nums">{text}</text></g>
);

const Drawing = memo(function Drawing({ s, d, height, look, rate, view, onMark, onPoint, clip }: {
  s: Scene; d: ChartData; height: number; look: Look; rate: number; view: View; onMark: (m: Mark) => void; onPoint: (at: number) => void; clip: string;
}) {
  const { x, y, right, shown, step, ry, base, bottom } = s, on = (l: Layer) => !look.off.includes(l);
  const mid = (c: Candle) => x(c.t + step / 2);
  const line = shown.map((c, i) => `${i ? "L" : "M"}${mid(c).toFixed(1)} ${y(c.c).toFixed(1)}`).join("");
  const openX = Math.max(LEFT, x(d.openAt)), closeX = Math.min(right, x(s.closed));
  const steps = d.held.map((h, i) => ({ ...h, until: d.held[i + 1]?.at ?? s.closed })).filter(h => h.size && h.until > view.from && h.at < view.to);
  const grouped = useMemo(() => marks(d.fills.filter(f => f.at >= view.from && f.at <= view.to), ((view.to - view.from) * 15) / (right - LEFT)), [d.fills, view, right]);
  const biggest = Math.max(...grouped.map(m => m.quantity), 1e-12);
  // The words beside the entry of an open trade stand on the side where the price leaves room, a line away from the words of the best or low point.
  const under = y(d.entry) < (TOP + height) / 2;
  let openY = under ? height - 6 : TOP + 12;
  if (on("points") && d.extremes) for (const py of [y(d.extremes.bestPrice), y(d.extremes.worstPrice)]) if (under ? py > height - 36 : py < TOP + 33) openY = py + (under ? 2 : 7);
  const area = s.line.length > 1 ? `M${x(s.line[0].at)} ${ry(0)}` + s.line.map(p => `L${x(p.at).toFixed(1)} ${ry(p.v).toFixed(1)}`).join("") + `L${x(s.line[s.line.length - 1].at)} ${ry(0)}Z` : "";
  const curve = s.line.map((p, i) => `${i ? "L" : "M"}${x(p.at).toFixed(1)} ${ry(p.v).toFixed(1)}`).join("");
  const tags = [{ p: d.entry, name: price(d.entry), tone: "text-primary" }, ...(s.last != null ? [{ p: s.last, name: price(s.last), tone: "text-foreground" }] : [])]
    .filter(t => t.p > s.low && t.p < s.high).map(t => ({ ...t, y: y(t.p), ty: y(t.p) }));
  if (tags.length === 2 && Math.abs(tags[0].ty - tags[1].ty) < 20) {
    const m = (tags[0].ty + tags[1].ty) / 2, up = tags[0].ty <= tags[1].ty ? 0 : 1;
    tags[up].ty = m - 10; tags[1 - up].ty = m + 10;
  }
  return (
    <>
      {priceTicks(s.low, s.high, Math.max(3, Math.round(height / 70))).map(p => (
        <g key={p}>
          <line x1={LEFT} x2={right} y1={y(p)} y2={y(p)} className="stroke-border" strokeOpacity={0.55} />
          {tags.every(t => Math.abs(t.ty - y(p)) > 15) && <text x={right + 8} y={y(p) + 4} className="fill-muted-foreground text-[11px] tabular-nums">{price(p)}</text>}
        </g>
      ))}
      {timeTicks(view, Math.max(3, Math.floor((right - LEFT) / 100))).map(t => (
        <g key={t.at}>
          <line x1={x(t.at)} x2={x(t.at)} y1={TOP} y2={bottom} className="stroke-border" strokeOpacity={0.35} />
          <text x={x(t.at)} y={bottom + 16} textAnchor="middle" className={cn("text-[11px]", t.kind === "time" || t.kind === "month" ? "fill-muted-foreground" : "fill-foreground font-medium")}>{tickLabel(t.at, t.kind)}</text>
        </g>
      ))}
      <g clipPath={`url(#${clip}-all)`}>
        {/* before the entry and after the exit: quieter */}
        <rect x={LEFT} y={TOP} width={Math.max(0, openX - LEFT)} height={bottom - TOP} className="fill-foreground" opacity={0.05} />
        <rect x={closeX} y={TOP} width={Math.max(0, right - closeX)} height={bottom - TOP} className="fill-foreground" opacity={0.05} />
        {on("shade") && look.style === "line" && (o => <g opacity={0.17}><path d={o.ahead} fill="var(--up-500)" /><path d={o.behind} fill="var(--down-500)" /></g>)(between(s, d))}
        {on("shade") && look.style === "candles" && shown.map(c => {
          const h = heldAt(d.held, Math.min(c.t + step, s.closed) - 1);
          if (!h?.size || c.t >= s.closed) return null;
          const a = Math.max(openX, x(c.t)), b = Math.min(closeX, x(c.t + step)), good = (c.c >= h.price) === d.long;
          return b > a && <rect key={c.t} x={a} width={b - a} shapeRendering="crispEdges" y={Math.min(y(c.c), y(h.price))} height={Math.abs(y(c.c) - y(h.price))} fill={good ? "var(--up-500)" : "var(--down-500)"} opacity={0.15} />;
        })}
        {look.style === "line" ? <path d={line} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" />
          : shown.map(c => {
            const colour = c.c >= c.o ? "var(--up-500)" : "var(--down-500)", quiet = c.t + step <= d.openAt || c.t >= s.closed;
            return (
              <g key={c.t} opacity={quiet ? 0.5 : 1}>
                <line x1={mid(c)} x2={mid(c)} y1={y(c.h)} y2={y(c.l)} stroke={colour} />
                <rect x={mid(c) - s.bar / 2} width={s.bar} y={y(Math.max(c.o, c.c))} height={Math.max(1, Math.abs(y(c.o) - y(c.c)))} rx={s.bar > 6 ? 1.5 : 0} fill={colour} />
              </g>
            );
          })}
        {on("average") && steps.map((h, i) => (
          <g key={h.at + ":" + i} className="stroke-primary" strokeWidth={2}>
            <line x1={x(h.at)} x2={x(h.until)} y1={y(h.price)} y2={y(h.price)} />
            {steps[i + 1] && <line x1={x(h.until)} x2={x(h.until)} y1={y(h.price)} y2={y(steps[i + 1].price)} strokeOpacity={0.5} />}
          </g>
        ))}
        {d.exit != null && <line x1={closeX} x2={right} y1={y(d.exit)} y2={y(d.exit)} className="stroke-foreground" strokeWidth={1.5} strokeDasharray="6 4" />}
        {/* opened and closed */}
        {[[d.openAt, say("Opened")], ...(d.closeAt ? [[d.closeAt, say("Closed")]] : [])].map(([t, name]) => (
          <line key={name} x1={x(t as number)} x2={x(t as number)} y1={TOP} y2={bottom} className="stroke-foreground" strokeOpacity={0.45} />
        ))}
        {on("fills") && grouped.map((m, i) => {
          const buy = m.side === "buy", r = 5 + 4 * Math.sqrt(m.quantity / biggest), cx = x(m.at), cy = y(m.price);
          return (
            <path key={i} d={buy ? `M${cx} ${cy + 2}l${-r} ${r * 1.7}h${2 * r}z` : `M${cx} ${cy - 2}l${-r} ${-r * 1.7}h${2 * r}z`} fill={buy ? "var(--up-500)" : "var(--down-500)"}
              className="cursor-pointer stroke-card" strokeWidth={2} paintOrder="stroke" onClick={() => onMark(m)} />
          );
        })}
        {/* an open trade: when it was taken, in words */}
        {d.closeAt == null && d.openAt >= view.from && d.openAt <= view.to && <>
          {!d.fills.length && <circle cx={x(d.openAt)} cy={y(d.entry)} r={5} className="fill-primary stroke-card" strokeWidth={2} />}
          <text x={x(d.openAt) + 6} y={openY} className="fill-foreground stroke-card text-[11px] font-semibold" strokeWidth={4} paintOrder="stroke">{say("Opened")} {when(d.openAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</text>
        </>}
        {on("points") && d.extremes && ([["best", d.extremes.bestAt, d.extremes.bestPrice, d.extremes.bestPnl], ["worst", d.extremes.worstAt, d.extremes.worstPrice, d.extremes.worstPnl]] as const).map(([k, t, p, v]) => {
          if (!v || t < view.from - step || t > view.to) return null;
          const cx = x(t), cy = y(p), up = p > (s.low + s.high) / 2, end = cx > right - 110;
          return (
            <g key={k} className="cursor-pointer" onClick={() => onPoint(t)}>
              <circle cx={cx} cy={cy} r={14} fill="transparent" />
              <circle cx={cx} cy={cy} r={5} fill={k === "best" ? "var(--up-500)" : "var(--down-500)"} className="stroke-card" strokeWidth={2} />
              <text x={cx + (end ? -9 : 9)} y={cy + (up ? -7 : 16)} textAnchor={end ? "end" : "start"} className="fill-foreground stroke-card text-[11px] font-semibold" strokeWidth={4} paintOrder="stroke">
                {say(k === "best" ? "Best {money}" : "Low {money}", { money: tinted(v * rate) })}
              </text>
            </g>
          );
        })}
      </g>
      {tags.map(t => <Tag key={t.tone} x={right + 3} y={t.ty} w={RIGHT - 5} text={t.name} tone={t.tone} />)}
      {/* the result over time */}
      {s.result > 0 && <><text x={LEFT + 2} y={base - 7} className="fill-muted-foreground text-[11px] font-semibold">{say("Result over time")}</text>
      {[s.rHigh, 0, s.rLow].filter((v, i) => (v === 0 ? i === 1 : Math.abs(ry(v) - ry(0)) > 14)).map(v => (
        <g key={v}>
          <line x1={LEFT} x2={right} y1={ry(v)} y2={ry(v)} className={v === 0 ? "stroke-foreground" : "stroke-border"} strokeOpacity={v === 0 ? 0.4 : 0.55} />
          <text x={right + 8} y={ry(v) + 4} className={cn("text-[11px] tabular-nums", v ? "fill-current" : "fill-muted-foreground")} style={v ? { color: v > 0 ? "var(--up-600)" : "var(--down-500)" } : undefined}>{tinted(v)}</text>
        </g>
      ))}
      <clipPath id={`${clip}-up`}><rect x={LEFT} y={base - 4} width={right - LEFT} height={Math.max(0, ry(0) - base + 4)} /></clipPath>
      <clipPath id={`${clip}-down`}><rect x={LEFT} y={ry(0)} width={right - LEFT} height={Math.max(0, bottom - ry(0))} /></clipPath>
      {(["up", "down"] as const).map(k => (
        <g key={k} clipPath={`url(#${clip}-${k})`}>
          <path d={area} fill={`var(--${k}-500)`} opacity={0.18} /><path d={curve} fill="none" stroke={`var(--${k}-500)`} strokeWidth={2} strokeLinejoin="round" />
        </g>
      ))}</>}
    </>
  );
});

function useWidth() {
  const box = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!, watch = new ResizeObserver(() => setWidth(el.clientWidth));
    setWidth(el.clientWidth); watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [box, width] as const;
}

const BRIEF: Look = { style: "line", off: ["points"] };
/** The price since an open trade was taken, without controls. `price`: the newest one known, which the chart then ends with. */
export function BriefChart({ d, price: now }: { d: ChartData; price: number | null }) {
  const clip = useId(), [box, width] = useWidth(), height = 130, view = useMemo<View>(() => ({ from: d.start, to: d.end }), [d]);
  const live = useMemo(() => { const c = d.candles[d.candles.length - 1]; return now == null ? d : { ...d, candles: [...d.candles.slice(0, -1), { ...c, c: now, h: Math.max(c.h, now), l: Math.min(c.l, now) }] }; }, [d, now]);
  const s = useScene(live, live.candles, d.step, view, width || 400, height, 1, 0);
  return (
    <div ref={box} dir="ltr" style={{ height: height + AXIS }}>
      {width > 0 && (
        <svg width={width} height={height + AXIS} role="img" aria-label={say("Price during the trade")} className="block">
          <clipPath id={`${clip}-all`}><rect x={LEFT} y={0} width={s.right - LEFT} height={height} /></clipPath>
          <Drawing s={s} d={live} height={height} look={BRIEF} rate={1} view={view} clip={clip} onMark={noop} onPoint={noop} />
        </svg>
      )}
    </div>
  );
}
const noop = () => {};

/** The whole chart in small, with the part shown marked on it. Drag the part to move it, or its edges to widen it. */
function Overview({ d, view, all, least, width, onView }: { d: ChartData; view: View; all: View; least: number; width: number; onView: (v: View) => void }) {
  const right = width - RIGHT, box = useRef<SVGSVGElement>(null), grab = useRef<{ kind: "move" | "from" | "to"; x: number; view: View } | null>(null);
  const x = (t: number) => LEFT + ((t - all.from) / (all.to - all.from)) * (right - LEFT);
  const path = useMemo(() => {
    const low = Math.min(...d.candles.map(c => c.l)), high = Math.max(...d.candles.map(c => c.h));
    return d.candles.map((c, i) => `${i ? "L" : "M"}${x(Math.min(c.t + d.step / 2, all.to)).toFixed(1)} ${(4 + ((high - c.c) / (high - low || 1)) * (MAP - 10)).toFixed(1)}`).join("");
  }, [d, width]); // eslint-disable-line react-hooks/exhaustive-deps
  const move = (e: PointerEvent) => {
    const g = grab.current;
    if (!g) return;
    const by = ((e.clientX - g.x) / (right - LEFT)) * (all.to - all.from);
    if (g.kind === "move") onView(within({ from: g.view.from + by, to: g.view.to + by }, all, least));
    else if (g.kind === "from") onView({ from: Math.max(all.from, Math.min(g.view.from + by, g.view.to - least)), to: g.view.to });
    else onView({ from: g.view.from, to: Math.min(all.to, Math.max(g.view.to + by, g.view.from + least)) });
  };
  const start = (kind: "move" | "from" | "to") => (e: PointerEvent) => { e.stopPropagation(); grab.current = { kind, x: e.clientX, view }; box.current?.setPointerCapture(e.pointerId); };
  const a = x(view.from), b = x(view.to);
  return (
    <svg ref={box} width={width} height={MAP} className="block touch-none select-none" role="presentation" onPointerMove={move} onPointerUp={() => { grab.current = null; }}
      onPointerDown={e => {
        const t = all.from + ((e.clientX - box.current!.getBoundingClientRect().left - LEFT) / (right - LEFT)) * (all.to - all.from), half = (view.to - view.from) / 2;
        onView(within({ from: t - half, to: t + half }, all, least));
      }}>
      <rect x={LEFT} y={0} width={right - LEFT} height={MAP - 2} rx={6} className="fill-muted" opacity={0.6} />
      <rect x={x(d.openAt)} y={0} width={Math.max(1, x(d.closeAt ?? d.end) - x(d.openAt))} height={MAP - 2} className="fill-primary" opacity={0.14} />
      <path d={path} fill="none" className="stroke-muted-foreground" strokeWidth={1.5} strokeLinejoin="round" />
      <rect x={LEFT} y={0} width={Math.max(0, a - LEFT)} height={MAP - 2} className="fill-card" opacity={0.6} /><rect x={b} y={0} width={Math.max(0, right - b)} height={MAP - 2} className="fill-card" opacity={0.6} />
      <rect x={a} y={0.75} width={Math.max(4, b - a)} height={MAP - 3.5} rx={5} className="cursor-grab fill-transparent stroke-primary active:cursor-grabbing" strokeWidth={1.5} onPointerDown={start("move")} />
      {(["from", "to"] as const).map(k => (
        <g key={k} className="cursor-ew-resize" onPointerDown={start(k)}>
          <rect x={(k === "from" ? a : b) - 9} y={0} width={18} height={MAP - 2} fill="transparent" /><rect x={(k === "from" ? a : b) - 3} y={MAP / 2 - 10} width={6} height={18} rx={3} className="fill-primary" />
        </g>
      ))}
    </svg>
  );
}

const Chip = ({ on, onClick, children, title }: { on?: boolean; onClick: () => void; children: ReactNode; title?: string }) => (
  <button type="button" data-dense aria-pressed={on} title={title} onClick={onClick}
    className={cn("inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors", on ? "border-primary/50 bg-primary/15 text-foreground" : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground")}>{children}</button>
);
const Read = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="min-w-0"><dt className="truncate text-[11px] text-muted-foreground">{name}</dt><dd className="truncate text-sm font-semibold tabular-nums"><bdi>{children}</bdi></dd></div>
);

export default function TradeChart({ d, id, rate = 1 }: { d: ChartData; id: number | string; rate?: number }) {
  const clip = useId(), [box, width] = useWidth(), svg = useRef<SVGSVGElement>(null);
  const height = width < 560 ? 240 : 330, total = height + GAP + RESULT + AXIS;
  const [look, setLook] = useState<Look>(savedLook);
  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify(look)); } catch { /* private mode */ } }, [look]);
  const toggle = (l: Layer) => setLook(v => ({ ...v, off: v.off.includes(l) ? v.off.filter(o => o !== l) : [...v.off, l] }));

  const all = useMemo<View>(() => ({ from: d.start, to: d.end }), [d]), least = Math.min(20 * 60_000, d.end - d.start);
  const [view, setView] = useState<View>(all), [size, setSize] = useState<string | null>(null), [drag, setDrag] = useState<{ a: number; b: number } | null>(null);
  const [mouse, setMouse] = useState<{ x: number; y: number | null } | null>(null);
  // An open trade's chart grows while it is looked at. A part that was zoomed into stays.
  const was = useRef(all);
  useEffect(() => { const old = was.current; was.current = all; setView(v => (v.from <= old.from && v.to >= old.to ? all : within(v, all, least))); }, [all, least]);

  // Finer (or chosen) candles for the part shown, with room on both sides so small moves need no new ones.
  const span = view.to - view.from, auto = sizeFor(span), name = size && span / SIZES[size] <= 900 ? size : auto;
  const [asked, setAsked] = useState<{ from: number; to: number; name: string } | null>(null);
  useEffect(() => {
    if (name === d.interval) { setAsked(null); return; }
    const covers = asked && asked.name === name && asked.from <= view.from && asked.to >= view.to;
    if (covers) return;
    const room = Math.min(span, (SIZES[name] * 900 - span) / 2);
    const id = setTimeout(() => setAsked({ from: Math.max(all.from, Math.floor(view.from - room)), to: Math.min(all.to, Math.ceil(view.to + room)), name }), 180);
    return () => clearTimeout(id);
  }, [name, view, asked, all, d.interval, span]);
  const part = useQuery({
    queryKey: ["trade-candles", id, asked],
    queryFn: async (): Promise<{ candles: Candle[]; step: number; from: number; to: number }> => {
      const r = await fetch(`/api/trade-story/${id}/chart?from=${asked!.from}&to=${asked!.to}&size=${asked!.name}`, { headers: { "x-dollars": "1" } });
      if (!r.ok) throw new Error(String(r.status));
      return { ...(await r.json()), from: asked!.from, to: asked!.to };
    },
    enabled: !!asked, staleTime: Infinity, placeholderData: prev => prev,
  });
  const finer = asked && part.data && part.data.candles.length > 1 && part.data.from <= view.from + 1 && part.data.to >= view.to - 1 ? part.data : null;
  const s = useScene(d, finer?.candles ?? d.candles, finer?.step ?? d.step, view, width || 800, height, rate);

  const zoom = useCallback((by: number, around?: number) => setView(v => {
    const mid = around ?? (v.from + v.to) / 2, share = (mid - v.from) / (v.to - v.from), next = (v.to - v.from) * by;
    return within({ from: mid - next * share, to: mid + next * (1 - share) }, all, least);
  }), [all, least]);
  const near = useCallback((at: number, wide?: number) => {
    const w = wide ?? Math.max(least, ((d.closeAt ?? d.end) - d.openAt) * 0.14);
    setView(within({ from: at - w / 2, to: at + w / 2 }, all, least));
  }, [all, d, least]);
  // Ctrl and the wheel (or two fingers) zoom; the wheel alone still scrolls the page.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0025), s.at(e.clientX - el.getBoundingClientRect().left)); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoom, s, width]);

  const spot = (e: PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return { x: Math.min(s.right, Math.max(LEFT, e.clientX - r.left)), y: e.clientY - r.top }; };
  const onDown = (e: PointerEvent) => { if (e.button !== 0 || (e.target as Element).closest(".cursor-pointer")) return; svg.current!.setPointerCapture(e.pointerId); const { x } = spot(e); setDrag({ a: x, b: x }); };
  const onMove = (e: PointerEvent) => { const p = spot(e); setMouse(p); if (drag) setDrag({ a: drag.a, b: p.x }); };
  const onUp = () => { if (drag && Math.abs(drag.a - drag.b) > 8) setView(within({ from: s.at(Math.min(drag.a, drag.b)), to: s.at(Math.max(drag.a, drag.b)) }, all, least)); setDrag(null); };
  const nearest = mouse && s.shown.length ? s.shown.reduce((a, c) => (Math.abs(s.x(c.t + s.step / 2) - mouse.x) < Math.abs(s.x(a.t + s.step / 2) - mouse.x) ? c : a)) : null;
  const onKey = (e: KeyboardEvent) => {
    const i = nearest ? s.shown.indexOf(nearest) : s.shown.length, go = e.key === "ArrowLeft" ? i - 1 : e.key === "ArrowRight" ? i + 1 : null;
    if (go != null) { const c = s.shown[Math.min(s.shown.length - 1, Math.max(0, go))]; if (c) setMouse({ x: s.x(c.t + s.step / 2), y: null }); }
    else if (e.key === "+" || e.key === "=") zoom(0.6);
    else if (e.key === "-") zoom(1 / 0.6);
    else if (e.key === "Escape") { setView(all); setMouse(null); }
    else return;
    e.preventDefault();
  };
  // The fills under the mouse.
  const under = useMemo(() => {
    if (!mouse || mouse.y == null || look.off.includes("fills")) return null;
    return marks(d.fills.filter(f => f.at >= view.from && f.at <= view.to), ((view.to - view.from) * 15) / (s.right - LEFT))
      .find(m => Math.abs(s.x(m.at) - mouse.x) < 11 && Math.abs(s.y(m.price) + (m.side === "buy" ? 9 : -9) - mouse.y!) < 15) ?? null;
  }, [mouse, d.fills, view, s, look.off]);

  // What the line above the chart says: the candle under the mouse, or how it ended.
  const now = nearest ?? null, moment = now ? Math.min(now.t + s.step, d.closeAt != null && now.t < d.closeAt ? d.closeAt : now.t + s.step) : (d.closeAt ?? d.end);
  const last = d.candles[d.candles.length - 1], shownPrice = now ? now.c : d.exit ?? last.c;
  const state = heldAt(d.held, moment), result = moment < d.openAt ? null : resultAt(d.held, moment, shownPrice, d.long);
  const from = state?.size ? state.price : d.entry, away = ((shownPrice - from) / from) * 100 * (d.long ? 1 : -1);
  const wholeShown = span > (all.to - all.from) * 0.98, after = afterClose(d), ex = d.extremes;
  const jump: [string, () => void][] = [
    [say("Entry"), () => near(d.openAt)], ...(ex && ex.bestPnl > 0 ? [[say("Best point"), () => near(ex.bestAt)] as [string, () => void]] : []),
    ...(ex && ex.worstPnl < 0 ? [[say("Low point"), () => near(ex.worstAt)] as [string, () => void]] : []), ...(d.closeAt ? [[say("Exit"), () => near(d.closeAt!)] as [string, () => void]] : []),
  ];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label={say("Go to")}>
          <Chip on={wholeShown} onClick={() => setView(all)}>{say("Whole trade")}</Chip>
          {jump.map(([n, go]) => <Chip key={n} onClick={go}>{n}</Chip>)}
        </div>
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label={say("Candle size")}>
          <Chip on={!size} onClick={() => setSize(null)} title={say("The size that suits the part you look at")}>{say("Auto")} · {name}</Chip>
          {d.sizes.filter(k => span / SIZES[k] <= 900 && span / SIZES[k] >= 8).map(k => <Chip key={k} on={size === k} onClick={() => setSize(k)}>{k}</Chip>)}
        </div>
        <div className="ms-auto flex items-center gap-1">
          <Chip on={look.style === "candles"} onClick={() => setLook(v => ({ ...v, style: "candles" }))} title={say("Candles")}><CandlestickChart className="h-3.5 w-3.5" /></Chip>
          <Chip on={look.style === "line"} onClick={() => setLook(v => ({ ...v, style: "line" }))} title={say("Line")}><LineChart className="h-3.5 w-3.5" /></Chip>
          <Chip onClick={() => zoom(1 / 0.6)} title={say("Zoom out")}><ZoomOut className="h-3.5 w-3.5" /></Chip>
          <Chip onClick={() => zoom(0.6)} title={say("Zoom in")}><ZoomIn className="h-3.5 w-3.5" /></Chip>
          {!wholeShown && <Chip onClick={() => setView(all)} title={say("Show the whole trade")}><Maximize2 className="h-3.5 w-3.5" /></Chip>}
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-x-4 gap-y-1.5 rounded-lg bg-muted/60 px-3 py-2 xl:grid-cols-[1.3fr_1fr_1fr_1.1fr_1fr_1.5fr]" aria-live="off">
        <Read name={now ? say("Time") : d.closeAt ? say("At the close") : say("Now")}>{when(now ? now.t : moment, s.step >= 86_400_000 && now ? { dateStyle: "medium" } : { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</Read>
        <Read name={say("Price")}>{price(shownPrice)}</Read>
        <Read name={say("Result")}>{result == null ? "–" : <Amount v={result * rate} />}</Read>
        <Read name={say("From average entry")}>{moment < d.openAt ? "–" : <span style={{ color: away >= 0 ? "var(--up-600)" : "var(--down-500)" }}>{withMinus(away, percent(Math.abs(away).toFixed(2)))}</span>}</Read>
        <Read name={say("Held")}>{state?.size ? amount(state.size) : "0"}</Read>
        <Read name={now ? say("High and low") : say("Average entry")}>{now ? `${price(now.h)} · ${price(now.l)}` : price(d.entry)}</Read>
      </dl>

      <div ref={box} dir="ltr" className="relative">
        {width > 0 && (
          <svg ref={svg} width={width} height={total} tabIndex={0} role="img" className="block cursor-crosshair touch-pan-y select-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={say("Price chart of this trade. Left and right arrows move through the candles, plus and minus zoom, Escape shows everything.")}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={() => { if (!drag) setMouse(null); }} onDoubleClick={() => setView(all)} onKeyDown={onKey}>
            <clipPath id={`${clip}-all`}><rect x={LEFT} y={0} width={s.right - LEFT} height={total} /></clipPath>
            <rect x={0} y={0} width={width} height={total} fill="transparent" />
            <Drawing s={s} d={d} height={height} look={look} rate={rate} view={view} clip={clip} onMark={m => near((m.fills[0].at + m.fills[m.fills.length - 1].at) / 2, Math.max(least, (m.fills[m.fills.length - 1].at - m.fills[0].at) * 1.6))} onPoint={near} />
            {drag && Math.abs(drag.a - drag.b) > 3 && <rect x={Math.min(drag.a, drag.b)} width={Math.abs(drag.a - drag.b)} y={TOP} height={total - TOP - AXIS} className="fill-primary stroke-primary" fillOpacity={0.16} strokeOpacity={0.6} />}
            {now && mouse && (
              <g className="pointer-events-none">
                <line x1={s.x(now.t + s.step / 2)} x2={s.x(now.t + s.step / 2)} y1={TOP} y2={total - AXIS} className="stroke-foreground" strokeOpacity={0.55} />
                {mouse.y != null && mouse.y > TOP && mouse.y < height && <>
                  <line x1={LEFT} x2={s.right} y1={mouse.y} y2={mouse.y} className="stroke-foreground" strokeOpacity={0.35} />
                  <Tag x={s.right + 3} y={mouse.y} w={RIGHT - 5} text={price(s.priceAt(mouse.y))} tone="text-muted-foreground" />
                </>}
                {result != null && moment <= s.closed && <circle cx={s.x(moment)} cy={s.ry(result * rate)} r={4.5} fill={result >= 0 ? "var(--up-500)" : "var(--down-500)"} className="stroke-card" strokeWidth={2} />}
              </g>
            )}
          </svg>
        )}
        {under && mouse && (
          <div className="pointer-events-none absolute z-10 w-52 rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg"
            style={{ left: Math.min(Math.max(0, mouse.x + 16), Math.max(0, width - 216)), top: Math.max(0, mouse.y! - 20) }}>
            <p className="font-semibold">{say(under.side === "buy" ? "Bought {x}" : "Sold {x}", { x: amount(under.quantity) })}</p>
            <p className="tabular-nums">{under.fills.length > 1 ? say("{n} orders, average price {price}", { n: under.fills.length, price: price(under.price) }) : say("at {price}", { price: price(under.price) })}</p>
            <p className="text-muted-foreground">{when(under.fills[0].at, { dateStyle: "medium", timeStyle: "short" })}{under.fills.length > 1 && <> – {when(under.fills[under.fills.length - 1].at, { dateStyle: "medium", timeStyle: "short" })}</>}</p>
            {under.fills.length > 1 && <p className="mt-1 border-t border-border pt-1 text-muted-foreground">{say("Click to see them one by one.")}</p>}
          </div>
        )}
        {width > 0 && <div className="mt-1"><Overview d={d} view={view} all={all} least={least} width={width} onView={setView} /></div>}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label={say("Show on the chart")}>
          {(Object.keys(LAYERS) as Layer[]).map(l => <Chip key={l} on={!look.off.includes(l)} onClick={() => toggle(l)}>
            <span aria-hidden className="text-[10px]">{l === "fills" ? <><span style={{ color: "var(--up-500)" }}>▲</span><span style={{ color: "var(--down-500)" }}>▼</span></> : l === "average" ? <span className="text-primary">━</span> : l === "points" ? <><span style={{ color: "var(--up-500)" }}>●</span><span style={{ color: "var(--down-500)" }}>●</span></> : <><span style={{ color: "var(--up-500)" }}>▒</span><span style={{ color: "var(--down-500)" }}>▒</span></>}</span>
            {say(LAYERS[l])}
          </Chip>)}
        </div>
        <p className="ms-auto text-xs text-muted-foreground">{say("Drag across the chart to zoom in. Double-click to go back.")}</p>
      </div>
      {after && Math.abs(after.pct) >= 0.01 && (
        <p className="text-sm text-muted-foreground">{say(after.pct > 0 ? "In the {time} after you closed, the price went {pct}% further your way." : "In the {time} after you closed, the price went {pct}% against the trade.", { time: spanText(after.over / 60_000), pct: Math.abs(after.pct).toFixed(2) })}</p>
      )}
      {!d.byFill && <p className="text-xs text-muted-foreground">{say("The single buys and sells of this trade are not known, so the result counts it as bought at the entry and sold at the exit.")}</p>}
    </div>
  );
}
