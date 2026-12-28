import { useEffect, useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { Plus, Search } from "lucide-react";
import { Amount } from "@/components/Amount";
import { LatestTrades } from "@/components/LatestTrades";
import { Switch } from "@/components/Panel";
import { TradeForm } from "@/components/TradeForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { isPhone } from "@/lib/cards";
import { coinTitle } from "@/lib/coin-names";
import { around, localDay, named } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { say } from "@/lib/say";
import { useTradeFormText } from "@/lib/trade-form-text";
import { useDates } from "@/lib/use-dates";
import { useTrades } from "@/lib/use-trades";
import { Big, CARD, LITE_START, LiteHead, LoadFailed, madeText, MoreInAdvanced, TradeLines } from "./parts";

const PAGE = isPhone() ? 15 : 25;
type Kind = "all" | "won" | "lost";

/** Trades in Lite: the coin, when, and what it gave. */
export default function LiteTrades() {
  const { t } = useI18n(), tx = useTradeFormText(), [dates, setDates] = useDates(LITE_START), { trades, isError, refetch } = useTrades(dates.from, dates.to);
  const [kind, setKind] = useState<Kind>("all"), [sort, setSort] = useState<"new" | "big">("new"), [q, setQ] = useState(""), [shown, setShown] = useState(PAGE), [form, setForm] = useState(false);
  // "?add=1" opens the form, as the guide's link does.
  const add = new URLSearchParams(useSearch()).get("add") === "1", [, go] = useLocation();
  useEffect(() => { if (add) { setForm(true); go("/trades", { replace: true }); } }, [add, go]);
  const list = useMemo(() => {
    const word = q.trim().toLowerCase();
    return (trades ?? []).filter(x => (kind === "all" || (kind === "won") === (x.net > 0)) && (!word || x.symbol.toLowerCase().includes(word) || coinTitle(x.coin).toLowerCase().includes(word)))
      .sort((a, b) => (sort === "big" ? Math.abs(b.net) - Math.abs(a.net) : a.at < b.at ? 1 : -1));
  }, [trades, kind, sort, q]);
  useEffect(() => setShown(PAGE), [list]);
  const net = list.reduce((a, x) => a + x.net, 0), won = list.filter(x => x.net > 0).length, n = (x: number) => x.toLocaleString("en-US");
  // A saved trade outside the chosen dates would seem to vanish, so the dates widen to take it in.
  const saved = (at: Date) => { const day = localDay(at); if (day < dates.from || day > dates.to) setDates(named(day < dates.from ? day : dates.from, day > dates.to ? day : dates.to)); };

  return (
    <div className="space-y-4 pb-10">
      <LiteHead title={t("nav.trades")} dates={dates} onDates={setDates}><Button size="sm" className="gap-1.5" onClick={() => setForm(true)}><Plus className="h-4 w-4" />{tx("add")}</Button></LiteHead>
      <TradeForm open={form} onOpenChange={setForm} onSaved={saved} />
      {isError ? <LoadFailed onRetry={() => refetch()} /> : !trades ? <Skeleton className="h-96 rounded-2xl" />
        : !trades.length ? <LatestTrades dates={dates} onGo={d => setDates(around(dates, d))}><p className={CARD}>{say("No finished trades in these dates.")}</p></LatestTrades>
        : <section className={CARD}>
          <Big label={kind === "all" && !q.trim() ? madeText(dates, net) : say("What these trades gave you, after fees")} note={say("[n|# trade|# trades]", { n: list.length }) + (kind === "all" && list.length ? ` · ${say("{n} won", { n: n(won) })}` : "")}><Amount v={net} /></Big>
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <Switch label={say("Result")} value={kind} onChange={k => setKind(k)} options={[["all", say("All")], ["won", say("Won")], ["lost", say("Lost")]]} />
            <Switch label={say("Order")} value={sort} onChange={k => setSort(k)} options={[["new", say("Newest first")], ["big", say("Biggest first")]]} />
            <span className="relative ms-auto w-full sm:w-56"><Search aria-hidden className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={e => setQ(e.target.value)} placeholder={say("Search a coin")} aria-label={say("Search a coin")} className="ps-9" /></span>
          </div>
          <div className="mt-2">{list.length ? <TradeLines trades={list.slice(0, shown)} /> : <p className="py-8 text-center text-[15px] text-muted-foreground">{t("trades.noResults")}</p>}</div>
          {list.length > shown && <div className="flex justify-center pt-3"><Button size="sm" variant="outline" onClick={() => setShown(shown + PAGE)}>{say("Show more")}</Button></div>}
        </section>}
      <MoreInAdvanced>{say("For prices, sizes, fees, tags, notes and every filter:")}</MoreInAdvanced>
    </div>
  );
}
