import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MoneyTick } from "@/components/Amount";
import type { BoardFilter } from "@/components/BoardControls";
import { CURSOR, tipOf } from "@/components/FollowTip";
import { TradesTip } from "@/components/Tips";
import { slotName } from "@/lib/chart-names";
import { say, when } from "@/lib/say";
import { whereOf } from "@/lib/source";
import { openSource } from "@/lib/source-view";

/**
 * The result of each trading day, for the dashboard's comfortable view (OnePeriod in BoardViews.tsx).
 * In a file of its own: the chart kit is large, and nothing else on the dashboard needs it.
 */
export default function DaysChart({ days, filter }: { days: { key: string; net: number }[]; filter: BoardFilter }) {
  const data = days.map(d => ({ key: d.key, net: d.net, label: when(d.key + "T12:00:00", { day: "numeric", month: "short" }) }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} className="cursor-pointer" onClick={(e: { activeTooltipIndex?: number } | null) => { const d = data[e?.activeTooltipIndex ?? -1]; if (d) openSource({ name: say("Net P&L"), measure: "net", from: d.key, to: d.key, where: whereOf(filter) }); }}>
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} interval="preserveStartEnd" minTickGap={24} />
        <YAxis tick={<MoneyTick />} width={60} />
        <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" />
        <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<(typeof data)[number]>(d => <TradesTip title={slotName("day", { from: d.key, to: d.key })} from={d.key} to={d.key} where={whereOf(filter)} hint={say("Click to look closer")} />)} />
        <Bar dataKey="net" radius={[3, 3, 0, 0]} maxBarSize={48} isAnimationActive={false}>
          {data.map((d, i) => <Cell key={i} fill={d.net >= 0 ? "var(--up-600)" : "var(--down-600)"} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
