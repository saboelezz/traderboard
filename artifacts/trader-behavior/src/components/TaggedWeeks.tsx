import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CURSOR, tipOf } from "@/components/FollowTip";
import { TipBox } from "@/components/Tips";
import { say, when } from "@/lib/say";
import type { tagging } from "@/lib/trade-groups";

type Week = ReturnType<typeof tagging>["weeks"][number];
const noon = (day: string) => `${day}T12:00:00`;

/** How many trades had a tag, week by week (Tags in TradesAside.tsx). In a file of its own: the chart kit is large, and it loads only when this is opened. */
export default function TaggedWeeks({ weeks }: { weeks: Week[] }) {
  return (
    <ResponsiveContainer width="100%" height={90}>
      <BarChart data={weeks.map(w => ({ ...w, share: w.tagged / w.n }))} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
        <XAxis dataKey="week" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={24} tickFormatter={v => when(noon(v), { month: "short", day: "numeric" })} />
        <YAxis hide domain={[0, 1]} />
        <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<Week>(w => (
          <TipBox title={say("Week of {date}", { date: when(noon(w.week), { dateStyle: "medium" }) })} lines={[{ name: say("Trades"), value: w.n }, { name: say("With a tag"), value: w.tagged }]} />
        ))} />
        <Bar dataKey="share" radius={[3, 3, 0, 0]} maxBarSize={16} fill="hsl(var(--primary))" isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
