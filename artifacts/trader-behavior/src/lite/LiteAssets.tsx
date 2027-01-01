import { useState } from "react";
import { Link } from "wouter";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Amount } from "@/components/Amount";
import { NoBalance } from "@/components/Assets";
import { coinName } from "@/lib/coins";
import { accountName, LiveMark, Money, sumOf, useBalance, useNow, withMoney, type BalanceData, type BalanceDay } from "@/components/Balance";
import { Fill } from "@/components/Fill";
import { tipOf } from "@/components/FollowTip";
import { ShareBar } from "@/components/Panel";
import { TipBox } from "@/components/Tips";
import { Skeleton } from "@/components/ui/skeleton";
import { coinPage } from "@/lib/coins";
import type { DateRange } from "@/lib/dates";
import { most } from "@/lib/heat";
import { useI18n } from "@/lib/i18n";
import { percent, say, when, withoutBalance } from "@/lib/say";
import { useDates } from "@/lib/use-dates";
import { Big, CARD, CoinLabel, Fact, inDates, LITE_START, LiteHead, LoadFailed, MoreInAdvanced } from "./parts";

/** Assets in Lite: the money there is now, how it got here, and the coins it is in. */
export default function LiteAssets() {
  const { t } = useI18n(), [dates, setDates] = useDates(LITE_START), { data, isError, refetch } = useBalance(dates.from, dates.to);
  return (
    <div className="space-y-4 pb-10">
      <LiteHead title={t("nav.assets")} dates={data?.accounts.length ? dates : undefined} onDates={setDates} />
      {isError ? <LoadFailed onRetry={() => refetch()} /> : !data ? <Skeleton className="h-96 rounded-2xl" /> : !data.accounts.length ? <NoBalance connected={data.connected} /> : <><Now data={data} dates={dates} /><Where data={data} dates={dates} /></>}
      <MoreInAdvanced>{say("For every day, every coin and every reason it changed:")}</MoreInAdvanced>
    </div>
  );
}

const dayName = (d: string) => when(`${d}T12:00:00`, { day: "numeric", month: "short" });
function Now({ data, dates }: { data: BalanceData; dates: DateRange }) {
  const now = sumOf(useNow(data.accounts)), c = data.change, gain = c ? c.change - c.in + c.out : 0;
  return (
    <section className={`${CARD} grid gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,1fr)_15.5rem]`}>
      <div className="min-w-0 space-y-4">
        <div><Big label={say("Money you have now")} note={c && <Fill text={c.change < 0 ? say("{when} it went down by {a}") : say("{when} it grew by {a}")} parts={{ when: inDates(dates), a: <Amount v={c.change} said className="font-bold" /> }} />}><Money v={now} /></Big><LiveMark /></div>
        {data.days.length > 1 ? (
          <div dir="ltr" className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.days} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
                <XAxis dataKey="day" tickFormatter={dayName} tick={{ fontSize: 13, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={48} />
                {/* From near the lowest day, so a change can be seen. */}
                <YAxis hide domain={[(least: number) => least * 0.98, (highest: number) => highest * 1.01]} />
                <Tooltip isAnimationActive={false} content={tipOf<BalanceDay>(d => <TipBox title={dayName(d.day)} lines={[{ name: say("Money you had"), value: <Money v={d.total} />, strong: true }]} />)} />
                <Area dataKey="total" type="monotone" stroke="var(--series-1)" strokeWidth={2.5} fill="var(--series-1)" fillOpacity={0.12} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : <p className="text-[15px] text-muted-foreground">{say("From tomorrow, a line here shows how your money grows.")}</p>}
      </div>
      {c && (
        <div className="grid content-start gap-3 sm:grid-cols-3 lg:grid-cols-1">
          <Fact label={gain < 0 ? say("Trading and prices took") : say("Trading and prices gave you")} value={<Amount v={gain} />} note={say("Your own deposits left aside")} />
          <Fact label={say("You put in")} value={<Money v={c.in} />} />
          <Fact label={say("You took out")} value={<Money v={c.out} />} />
        </div>
      )}
    </section>
  );
}

const FEW = 6;
function Where({ data, dates }: { data: BalanceData; dates: DateRange }) {
  const [all, setAll] = useState(false), accounts = useNow(data.accounts), total = sumOf(accounts), sums = new Map<string, number>();
  for (const a of accounts) for (const c of a.coins) sums.set(c.coin, (sums.get(c.coin) ?? 0) + c.usd);
  const coins = [...sums].filter(([, v]) => v > total / 1000).sort((a, b) => b[1] - a[1]), top = most(coins.map(([, v]) => v)), places = withMoney(accounts).sort((a, b) => b.total - a.total);
  const share = (v: number) => (total > 0 ? percent(Math.round((v / total) * 100)) : undefined);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {!withoutBalance() && <section className={CARD}>
        <h2 className="mb-3 text-lg font-bold">{say("Your coins")}</h2>
        <ul className="space-y-1">
          {(all ? coins : coins.slice(0, FEW)).map(([coin, v]) => (
            <li key={coin}>
              <Link href={coinPage(coin, dates.from, dates.to)} className="-mx-2 block rounded-lg px-2 py-1.5 hover:bg-muted/50">
                <ShareBar v={v} most={top} paint="var(--series-1)" note={share(v)} value={<Money v={v} className="text-base" />}
                  name={<CoinLabel coin={coin} name={coin ? undefined : coinName(coin)} />} />
              </Link>
            </li>
          ))}
        </ul>
        {coins.length > FEW && <button type="button" onClick={() => setAll(!all)} className="mt-3 text-sm font-semibold text-primary hover:underline">{all ? say("Show fewer") : say("Show all {n}", { n: coins.length })}</button>}
      </section>}
      <section className={CARD}>
        <h2 className="mb-3 text-lg font-bold">{say("Where it is")}</h2>
        <ul className="space-y-3">{places.map(a => <li key={a.id}><ShareBar v={a.total} most={most(places.map(p => p.total))} paint="var(--series-1)" name={<span className="text-[15px] font-semibold">{accountName(a)}</span>} note={share(a.total)} value={<Money v={a.total} className="text-base" />} /></li>)}</ul>
      </section>
    </div>
  );
}
