import { useLocation } from "wouter";
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Amount } from "@/components/Amount";
import { CURSOR, tipOf } from "@/components/FollowTip";
import { TipBox } from "@/components/Tips";
import { slotName, tick } from "@/lib/chart-names";
import { named, type DateRange } from "@/lib/dates";
import type { Span, spansOf } from "@/lib/review-parts";
import { say } from "@/lib/say";

/** The chart of DayBars (parts.tsx), in a file of its own: the chart kit is large, and the other pages of Lite have no chart of this kind. */
export default function DayBars({ step, spans, onDates }: ReturnType<typeof spansOf> & { onDates: (r: DateRange) => void }) {
  const [, go] = useLocation();
  const open = (e: { activeTooltipIndex?: number } | null) => { const s = spans[e?.activeTooltipIndex ?? -1]; if (s?.finished) { if (step === "day") go(`/day/${s.from}`); else onDates(named(s.from, s.to)); } };
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={spans} margin={{ top: 4, right: 4, bottom: 0, left: 4 }} className="cursor-pointer" onClick={open}>
        <XAxis dataKey="from" tickFormatter={(d: string) => tick(step, d)} tick={{ fontSize: 13, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={36} />
        <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" strokeOpacity={0.6} />
        <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<Span>(s => (
          <TipBox title={slotName(step, s)} hint={!s.finished ? undefined : step === "day" ? say("Click to open the day") : say("Click to see these dates")}
            lines={s.finished ? [{ name: say("Trades"), value: s.finished }, { name: say("Result after fees"), value: <Amount v={s.net} />, strong: true }] : [{ name: say("Trades"), value: 0 }]} />
        ))} />
        <Bar dataKey="net" maxBarSize={20} radius={[4, 4, 0, 0]} isAnimationActive={false}>{spans.map(s => <Cell key={s.from} fill={s.net >= 0 ? "var(--up-600)" : "var(--down-600)"} />)}</Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
