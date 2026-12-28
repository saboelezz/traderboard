import type { ReactNode } from "react";
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MoneyTick } from "@/components/Amount";
import { CURSOR, hover, tipOf } from "@/components/FollowTip";
import type { BoardFilter, Compare } from "@/components/BoardControls";
import { HealthChips } from "@/components/DashboardHealth";
import { useEarly } from "@/components/HabitCheck";
import { Label as Explain } from "@/components/Info";
import { SourceScope, Sourced } from "@/components/Sourced";
import { TradesTip } from "@/components/Tips";
import { Before, Ltr, Money, PeriodSelect, PeriodTip, pct, tileName, useTileDates, type Tile } from "@/components/MoneyBoard";
import { useBoardText } from "@/lib/board-text";
import { slotName } from "@/lib/chart-names";
import { say, when } from "@/lib/say";
import { whereOf } from "@/lib/source";
import { openSource } from "@/lib/source-view";
import { cn } from "@/lib/utils";

/** The dashboard's periods in the compact and the comfortable view. The standard view's cards are in MoneyBoard. */

const dayName = (d: string) => slotName("day", { from: d, to: d });
/** The result of each trading day as thin bars, up or down from the middle. */
function DayBars({ tile }: { tile: Tile }) {
  const days = (tile.groups?.day ?? []).slice(-60);
  if (days.length < 2) return <div className="h-6" />;
  const top = Math.max(...days.map(d => Math.abs(d.net)), 0.01), w = 100 / days.length;
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true" className="h-6 w-full">
      {days.map((d, i) => { const h = Math.max(0.6, (Math.abs(d.net) / top) * 11.5); return <rect key={d.key} x={i * w + w * 0.12} width={w * 0.76} y={d.net >= 0 ? 12 - h : 12} height={h} fill={d.net >= 0 ? "var(--up-600)" : "var(--down-600)"} />; })}
      {days.map((d, i) => <rect key={d.key} x={i * w} width={w} y="0" height="24" fill="transparent" {...hover(() => <TradesTip title={dayName(d.key)} from={d.key} to={d.key} />)} />)}
    </svg>
  );
}

/** A period that can be opened; once open there is nothing to press, so its numbers can be. */
const Opener = ({ open, onOpen, children }: { open: boolean; onOpen: () => void; children: ReactNode }) => (open
  ? <div className="px-3 py-2">{children}</div>
  : <button type="button" onClick={onOpen} className="block w-full rounded-lg px-3 py-2 text-start hover:bg-muted/60">{children}</button>);

/** Compact: the periods down one side and the open one's trades beside them, all on one screen, like a mail box. */
export function SideBySide({ filter, tiles, open, today, compare, onChoose, onOpen, children }: {
  filter: BoardFilter; tiles: Tile[]; open: number; today: string; compare: Compare; onChoose: (i: number, id: string) => void; onOpen: (i: number) => void; children: ReactNode;
}) {
  const tx = useBoardText();
  const dates = useTileDates();
  const early = !!useEarly();
  return (
    <div className="grid gap-3 md:grid-cols-[14.5rem_minmax(0,1fr)] md:h-[calc(100vh-18rem)] md:min-h-[32rem]">
      <div className="flex flex-col gap-2 overflow-y-auto" role="group" aria-label={say("Periods")}>
        {tiles.map((x, i) => {
          const t = x.totals, active = i === open;
          return (
            <SourceScope key={i} from={x.totals.finished ? x.from : ""} to={x.to} where={whereOf(filter)}>
            <div {...hover(() => <PeriodTip tile={x} title={tileName(tx, x)} sub={dates(x.from, x.to)} filter={filter} hint={active ? undefined : say("Click to open this period")} />)} className={cn("rounded-lg border bg-card shrink-0", active ? "border-primary ring-1 ring-primary" : "border-border")}>
              {active && <div className="px-3 pt-2.5"><PeriodSelect plain tile={x} today={today} onChoose={id => onChoose(i, id)} /></div>}
              <Opener open={active} onOpen={() => onOpen(i)}>
                <span className="flex items-baseline justify-between gap-2">
                  {active ? <span className="text-xs text-muted-foreground">{tx("result")}</span> : <span className="min-w-0 truncate text-sm font-semibold">{tileName(tx, x)}</span>}
                  {active ? <Sourced m="net" name={tx("result")} className="text-xl font-bold"><Money v={t.finished ? t.net : null} /></Sourced> : <Money v={t.finished ? t.net : null} className="font-bold" />}
                </span>
                {!active && <span className="flex justify-between text-[11px] leading-4 text-muted-foreground"><span>{dates(x.from, x.to)}</span><Ltr>{t.finished ? `${t.finished} · ${pct(t.winRate)}` : ""}</Ltr></span>}
                {t.finished > 0 && <DayBars tile={x} />}
              </Opener>
              {active && (
                <dl className="space-y-0.5 border-t border-border px-3 py-2 text-xs">
                  {([
                    ["trades", tx("trades"), <Sourced m="trades" name={tx("trades")}><Ltr>{t.finished}</Ltr></Sourced>],
                    ["win", tx("winRate"), <Sourced m="winRate" name={tx("winRate")}><Ltr>{pct(t.winRate)}</Ltr></Sourced>],
                    ["fees", tx("fees"), <Sourced m="fees" name={tx("fees")}><Money v={t.finished ? -t.fees : null} /></Sourced>],
                    ["habits", early ? say("Trades with a habit") : tx("habits_col"), <Sourced m="habits" name={early ? say("Trades with a habit") : tx("habits_col")}><Money v={x.habitTrades ? x.habitsNet : null} /></Sourced>],
                  ] as const).map(([k, label, value]) => <div key={k} className="flex justify-between gap-2"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>)}
                  <Before tile={x} compare={compare} className="pt-1 text-[11px] leading-4" />
                </dl>
              )}
            </div>
            </SourceScope>
          );
        })}
      </div>
      <div className="grid min-h-0 min-w-0">{children}</div>
    </div>
  );
}

/** Comfortable: the periods as large buttons, and the chosen one on its own with the result of each of its days. */
export function OnePeriod({ filter, tiles, open, today, compare, filtered, onChoose, onOpen }: {
  filter: BoardFilter; tiles: Tile[]; open: number; today: string; compare: Compare; filtered: boolean; onChoose: (i: number, id: string) => void; onOpen: (i: number) => void;
}) {
  const tx = useBoardText();
  const dates = useTileDates();
  const early = !!useEarly();
  const tile = tiles[open];
  if (!tile) return null;
  const t = tile.totals;
  const days = (tile.groups?.day ?? []).map(d => ({ key: d.key, net: d.net, label: when(d.key + "T12:00:00", { day: "numeric", month: "short" }) }));
  return (
    <SourceScope from={t.finished ? tile.from : ""} to={tile.to} where={whereOf(filter)}>
    <div className="space-y-4">
      <div className="grid grid-cols-5 max-md:grid-cols-2 gap-3" role="tablist" aria-label={say("Periods")}>
        {tiles.map((x, i) => (
          <button key={i} type="button" role="tab" aria-selected={i === open} onClick={() => onOpen(i)}
            {...hover(() => <PeriodTip tile={x} title={tileName(tx, x)} sub={dates(x.from, x.to)} filter={filter} hint={i === open ? undefined : say("Click to open this period")} />)}
            className={cn("rounded-xl border p-3 text-start min-w-0 max-md:last:odd:col-span-2 transition-colors", i === open ? "tile-head-0 border-transparent text-white" : "border-border bg-card hover:border-primary/60")}>
            <span className="block font-semibold truncate">{tileName(tx, x)}</span>
            <span className={cn("block text-xs truncate", i === open ? "opacity-90" : "text-muted-foreground")}>{dates(x.from, x.to)}</span>
            {/* The dark button is no background for red and green, so the open period's result is only in the panel below. */}
            {i !== open && <Money v={x.totals.finished ? x.totals.net : null} className="block mt-1 text-lg font-bold" />}
          </button>
        ))}
      </div>
      <section className="rounded-2xl border border-border bg-card p-6 grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2 space-y-4 min-w-0">
          <div className="max-w-64"><PeriodSelect plain tile={tile} today={today} onChoose={id => onChoose(open, id)} /></div>
          <div>
            <p className="text-sm text-muted-foreground"><Explain term="netPnl">{tx("result")}</Explain></p>
            <Sourced m="net" name={tx("result")} className="block w-fit text-5xl font-bold leading-tight"><Money v={t.finished ? t.net : null} /></Sourced>
            <Before tile={tile} compare={compare} className="text-sm mt-1" />
          </div>
          <dl className="grid grid-cols-2 gap-4">
            {([
              ["trades", tx("trades"), <Sourced m="trades" name={tx("trades")}><Ltr>{t.finished}</Ltr></Sourced>],
              ["win", <Explain term="winRate">{tx("winRate")}</Explain>, <Sourced m="winRate" name={tx("winRate")}><Ltr>{pct(t.winRate)}</Ltr></Sourced>],
              ["fees", <Explain term="fees">{tx("fees")}</Explain>, <Sourced m="fees" name={tx("fees")}><Money v={t.finished ? -t.fees : null} /></Sourced>],
              ["habits", <Explain wrap term="behaviouralCost">{early ? say("Trades with a habit") : tile.habitsNet > 0 ? tx("habitGain") : tx("habitCost")}</Explain>, <Sourced m="habits" name={early ? say("Trades with a habit") : tile.habitsNet > 0 ? tx("habitGain") : tx("habitCost")}><Money v={tile.habitTrades ? tile.habitsNet : null} /></Sourced>],
            ] as const).map(([k, label, value]) => (
              <div key={k}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-xl font-semibold">{value}</dd></div>
            ))}
          </dl>
          {!filtered && <HealthChips from={tile.from} to={tile.to} />}
        </div>
        <div className="lg:col-span-3 min-w-0 flex flex-col">
          <h2 className="font-semibold mb-2">{say("Net P&L of each trading day")}</h2>
          {days.length === 0 ? <p className="text-sm text-muted-foreground">{tx("noTrades")}</p> : (
            <div dir="ltr" className="flex-1 min-h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={days} className="cursor-pointer" onClick={(e: { activeTooltipIndex?: number } | null) => { const d = days[e?.activeTooltipIndex ?? -1]; if (d) openSource({ name: say("Net P&L"), measure: "net", from: d.key, to: d.key, where: whereOf(filter) }); }}>
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis tick={<MoneyTick />} width={60} />
                  <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<(typeof days)[number]>(d => <TradesTip title={dayName(d.key)} from={d.key} to={d.key} where={whereOf(filter)} hint={say("Click to look closer")} />)} />
                  <Bar dataKey="net" radius={[3, 3, 0, 0]} maxBarSize={48} isAnimationActive={false}>
                    {days.map((d, i) => <Cell key={i} fill={d.net >= 0 ? "var(--up-600)" : "var(--down-600)"} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>
    </div>
    </SourceScope>
  );
}
