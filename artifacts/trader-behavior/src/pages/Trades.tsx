import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearch } from "wouter";
import { format } from "date-fns";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronUp, ListOrdered, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { Amount, moneyTone } from "@/components/Amount";
import { CoinLogo } from "@/components/CoinLogo";
import DateChooser from "@/components/DateChooser";
import { Fees } from "@/components/FeeParts";
import { Fill } from "@/components/Fill";
import { hover } from "@/components/FollowTip";
import { Liquidated } from "@/components/MoneyMoves";
import { PageHead, Tile } from "@/components/Panel";
import { AmountSide } from "@/components/SortHead";
import { netBy, StepBars, stepsFor } from "@/components/Steps";
import { TradeTip } from "@/components/Tips";
import { TradeActions, TradeForm, type EditableTrade } from "@/components/TradeForm";
import TradeNotes from "@/components/TradeNotes";
import TradesAside from "@/components/TradesAside";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { amt, displayCurrency, settleAmount, settleText, tinted } from "@/lib/currency";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { press } from "@/lib/press";
import { say, spanText, when, percent } from "@/lib/say";
import type { FeeParts } from "@/lib/source";
import { useTradeFormText } from "@/lib/trade-form-text";
import { byDay, ends, GROUPINGS, isLong, LEVERAGE, type Grouping, type ListedTrade } from "@/lib/trade-groups";
import { oneOf, useKept } from "@/lib/use-kept";
import { useDates } from "@/lib/use-dates";
import { cn } from "@/lib/utils";

/**
 * Trades: "Every trade you made, and what it gave you." What the list adds up to first, then its trades day by day,
 * and beside them what made the result. The filters are in the address, so a list can be linked to and comes back as it was.
 * Numbers: GET /api/trades, /overview, /narrative and /analytics (api-python/traderboard/trade_list.py).
 */

interface TradeItem {
  id: number;
  timestamp: string;
  /** Its day on the customer's own clock. */
  day: string;
  exchange: string;
  instrumentType: string;
  asset: string;
  symbol: string;
  direction: string;
  positionSize: number;
  entryPrice: number;
  exitPrice: number | null;
  fees: number;
  feeParts?: FeeParts | null;
  funding?: number | null;
  realizedPnl?: number | null;
  /** After fees. Missing while the trade is open. */
  netPnl?: number | null;
  /** The dollar result, sent when the site shows another currency. */
  usdNet?: number;
  leverage: number;
  isOpen: boolean;
  durationMinutes: number | null;
  tags: string[];
  remarks: string | null;
  fundingRate: number | null;
  liquidated?: boolean;
  marginUsed: number | null;
  expiry: string | null;
  strikePrice: number | null;
  optionType: string | null;
  closedAt: string | null;
  /** Typed in by the customer, so it can be changed or deleted here. */
  addedByHand: boolean;
}

interface TradesResponse {
  trades: TradeItem[];
  total: number;
  page: number;
  limit: number;
}

interface NarrativeResponse {
  stats: {
    totalTrades: number;
    closedTrades: number;
    openTrades: number;
    winners: number;
    losers: number;
    totalPnl: number;
    totalFees: number;
    feeParts?: FeeParts;
    netPnl: number;
    winRate: number;
    avgLeverage: number;
    avgWin: number | null;
    avgLoss: number | null;
    liquidated: number;
  } | null;
}

/** Everything imported so far, whatever the page is filtered to. */
interface Overview {
  total: number;
  kinds: { key: string; n: number }[];
  coins: { key: string; n: number }[];
  exchanges: { key: string; n: number }[];
  first: string | null;
  last: string | null;
  tags: string[];
}

type SortKey = "opened" | "closed" | "symbol" | "side" | "value" | "net" | "fees" | "held";
interface Sort { key: SortKey; dir: "asc" | "desc" }

interface Filters {
  asset: string;
  exchange: string;
  direction: string;
  instrumentType: string;
  leverageMin: string;
  leverageMax: string;
  pnlMin: string;
  pnlMax: string;
  dateFrom: string;
  dateTo: string;
  tags: string;
  /** One exact symbol, set by links such as a coin row on the Dashboard. */
  symbol: string;
  result: string;
  held: string;
  valueMin: string;
  valueMax: string;
  plan: string;
  mood: string;
  notes: string;
  tagged: string;
}

const defaultFilters: Filters = {
  asset: "", exchange: "", direction: "", instrumentType: "",
  leverageMin: "", leverageMax: "", pnlMin: "", pnlMax: "",
  dateFrom: "", dateTo: "", tags: "", symbol: "",
  result: "", held: "", valueMin: "", valueMax: "", plan: "", mood: "", notes: "", tagged: "",
};
/** Names in the address that other pages' links already use. */
const IN_ADDRESS: Partial<Record<keyof Filters, string>> = { instrumentType: "market", direction: "side", dateFrom: "from", dateTo: "to" };
const FILTER_KEYS = Object.keys(defaultFilters) as (keyof Filters)[];
const kindName = (k: string) => (k === "usdm" ? say("USD futures") : k === "coinm" ? say("COIN-M futures") : k === "spot" ? say("Spot") : k === "options" ? say("Options") : k === "margin" ? say("Margin") : say("Futures"));

function formatDuration(minutes: number | null, isOpen: boolean, tOpen: string): string {
  if (isOpen) return tOpen;
  if (minutes == null) return "-";
  return spanText(minutes);
}

function buildQueryString(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  for (const k of FILTER_KEYS) if (filters[k] && filters[k] !== "all") params.set(k, filters[k]);
  return params;
}

const isOn = (v: string) => !!v && v !== "all";
/** The dates have their own control, so they are not counted. */
function countActiveFilters(f: Filters): number {
  const pairs = [["leverageMin", "leverageMax"], ["pnlMin", "pnlMax"], ["valueMin", "valueMax"]] as const;
  const single = ["asset", "symbol", "exchange", "direction", "instrumentType", "tags", "result", "held", "plan", "mood", "notes", "tagged"] as const;
  return single.filter(k => isOn(f[k])).length + pairs.filter(([x, y]) => f[x] || f[y]).length;
}

/** Everything about a row of the list. */
const tradeTip = (x: TradeItem) => <TradeTip hint={say("Click to open the trade")} t={{ symbol: x.symbol, side: ["buy", "long", "open_long"].includes(x.direction) ? "long" : "short", market: x.instrumentType, at: x.timestamp, closedAt: x.isOpen ? null : x.closedAt,
  entry: x.entryPrice, exit: x.exitPrice, size: x.positionSize, fees: x.fees, gross: (x.netPnl ?? 0) + x.fees, net: x.netPnl ?? 0, habit: null, mood: null, planFollowed: null }} />;

/** As in the box that opens over a trade. */
const price = (n: number) => <bdi dir="ltr">{n.toLocaleString("en-US", { maximumSignificantDigits: 7 })}</bdi>;

export default function Trades() {
  const { t } = useI18n();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<Filters>(() => {
    const q = new URLSearchParams(window.location.search);
    const read = Object.fromEntries(FILTER_KEYS.map(k => [k, q.get(IN_ADDRESS[k] ?? k) ?? ""])) as unknown as Filters;
    return { ...read, symbol: read.symbol.toUpperCase() };
  });
  const [sort, setSort] = useState<Sort>(() => {
    const [key, dir] = (new URLSearchParams(window.location.search).get("sort") ?? "").split(".");
    return ["opened", "closed", "symbol", "side", "value", "net", "fees", "held"].includes(key) ? { key: key as SortKey, dir: dir === "asc" ? "asc" : "desc" } : { key: "opened", dir: "desc" };
  });
  // What the side column splits the result by. "How long you hold" on Review asks for one in its link; the address keeps only the filters, so it is read once.
  const [by, setBy] = useKept<Grouping>("tb_trades_by", "coin", oneOf(GROUPINGS)), [asked] = useState(() => oneOf(GROUPINGS)(new URLSearchParams(window.location.search).get("made")));
  useEffect(() => { if (asked) setBy(asked); }, [asked, setBy]);
  const [showFilters, setShowFilters] = useState(false);
  // A link that asks for certain trades but names no dates means all of them.
  const [timeRange, setTimeRange] = useDates("all", window.location.search.length > 1);
  const [limit, setLimit] = useState(50);

  // The form for adding a trade by hand, or changing one. "?add=1" opens it, as the guide's link does.
  const tx = useTradeFormText();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EditableTrade | undefined>();
  const search = useSearch();
  const [, go] = useLocation();
  useEffect(() => {
    if (new URLSearchParams(search).get("add") !== "1") return;
    setEditing(undefined);
    setFormOpen(true);
    go("/trades", { replace: true });
  }, [search, go]);
  const addTrade = () => { setEditing(undefined); setFormOpen(true); };
  const editTrade = (trade: EditableTrade) => { setEditing(trade); setFormOpen(true); };
  // A saved trade outside the chosen dates would seem to vanish, so the dates widen to take it in.
  const showSaved = (openedAt: Date) => {
    const day = format(openedAt, "yyyy-MM-dd");
    if (day >= timeRange.from && day <= timeRange.to) return;
    setTimeRange({ from: day < timeRange.from ? day : timeRange.from, to: day > timeRange.to ? day : timeRange.to, preset: "custom" });
  };

  useEffect(() => {
    setFilters(prev => ({ ...prev, dateFrom: timeRange.from, dateTo: timeRange.to }));
    setPage(1);
  }, [timeRange.from, timeRange.to]);

  const updateFilter = useCallback((key: keyof Filters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(1);
  }, []);

  const clearFilters = useCallback(() => {
    setFilters(prev => ({ ...defaultFilters, dateFrom: prev.dateFrom, dateTo: prev.dateTo }));
    setPage(1);
  }, []);
  // First click: biggest or newest first (A to Z for names). Second click turns it around.
  const sortBy = (key: SortKey) => {
    setSort(prev => ({ key, dir: prev.key === key ? (prev.dir === "desc" ? "asc" : "desc") : key === "symbol" ? "asc" : "desc" }));
    setPage(1);
  };
  // The address keeps the filters, so going back from a trade finds the same list.
  useEffect(() => {
    const q = new URLSearchParams();
    for (const k of FILTER_KEYS) {
      if (!isOn(filters[k]) || (timeRange.preset === "all" && (k === "dateFrom" || k === "dateTo"))) continue;
      q.set(IN_ADDRESS[k] ?? k, filters[k]);
    }
    if (sort.key !== "opened" || sort.dir !== "desc") q.set("sort", `${sort.key}.${sort.dir}`);
    if (new URLSearchParams(window.location.search).get("add") === "1") return;
    const next = window.location.pathname + (q.size ? `?${q}` : "");
    if (next !== window.location.pathname + window.location.search) window.history.replaceState(window.history.state, "", next);
  }, [filters, sort, timeRange.preset]);

  const activeFilterCount = countActiveFilters(filters);

  const filterQs = useMemo(() => buildQueryString(filters).toString(), [filters]);
  const qs = `${filterQs}&page=${page}&limit=${limit}&sort=${sort.key}&dir=${sort.dir}`;
  const { data: overview } = useQuery<Overview>({ queryKey: ["trades-overview"], queryFn: () => getJson("/api/trades/overview"), staleTime: 30_000 });

  const { data, isLoading } = useQuery<TradesResponse>({
    queryKey: ["trades-advanced", qs],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const resp = await fetch(`/api/trades?${qs}`);
      if (!resp.ok) throw new Error("Failed to fetch trades");
      return resp.json();
    },
  });

  const { data: narrativeData } = useQuery<NarrativeResponse>({
    queryKey: ["trades-narrative", filterQs],
    queryFn: async () => {
      const resp = await fetch(`/api/trades/narrative?${filterQs}`);
      if (!resp.ok) throw new Error("Failed to fetch narrative");
      return resp.json();
    },
    staleTime: 30000,
  });

  const { data: listed } = useQuery<{ items: ListedTrade[]; total: number }>({
    queryKey: ["trades-analytics", filterQs], queryFn: () => getJson(`/api/trades/analytics?${filterQs}`), staleTime: 30_000, placeholderData: keepPreviousData,
  });

  const totalPages = data ? Math.ceil(data.total / limit) : 1;
  const trades = data?.trades ?? [];
  // Tags already used on this page come first in the list to pick from.
  const usedTags = [...new Set([...trades.flatMap(x => x.tags), ...(overview?.tags ?? [])])];
  const st = narrativeData?.stats;
  const items = listed?.items ?? [], days = useMemo(() => byDay(items), [listed]); // eslint-disable-line react-hooks/exhaustive-deps
  /** In time order the list stands day by day; sorted by anything else it is one list. */
  const daily = sort.key === "opened";
  const pickGroup = (by: Grouping, key: string) => {
    const [min, max] = LEVERAGE[key] ?? ["", ""];
    setFilters(prev => ({ ...prev, ...(by === "coin" ? { asset: key } : by === "side" ? { direction: key } : by === "held" ? { held: key } : { leverageMin: min, leverageMax: max }) }));
    setPage(1);
  };

  const sortButton = (key: SortKey, label: string) => {
    const on = sort.key === key, Arrow = sort.dir === "asc" ? ArrowUp : ArrowDown;
    return (
        <button type="button" onClick={() => sortBy(key)} title={say("Sort by this column")} className={`group/s inline-flex items-center gap-1 whitespace-nowrap hover:text-foreground ${on ? "font-semibold text-foreground" : ""}`}>
          {label}{on ? <Arrow className="h-3.5 w-3.5 text-primary" /> : <ArrowUpDown className="h-3 w-3 opacity-40 group-hover/s:opacity-100" />}
        </button>
    );
  };
  /** One heading for one or two things to sort by. */
  const sortHead = (...by: [SortKey, string][]) => (
    <th key={by[0][0]} className={cn(HEAD, "whitespace-nowrap")} aria-sort={by.some(([k]) => k === sort.key) ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      {/* Two in one column stand as their values do: the second under the first. */}
      {by.map(([k, label], i) => <span key={k} className={cn("block", i > 0 && "text-[11px]")}>{sortButton(k, label)}</span>)}
    </th>
  );

  const inList = (key: "result" | "direction", options: [string, string][]) => (
    <div className="seg" role="group" aria-label={key === "result" ? say("Result") : t("trades.direction")}>{([["", say("All")], ...options] as [string, string][]).map(([k, name]) => {
      const on = (isOn(filters[key]) ? filters[key] : "") === k;
      return <button key={k} type="button" aria-pressed={on} onClick={() => updateFilter(key, k)} className={cn("px-2.5 py-1 text-xs font-medium", !on && "text-muted-foreground")}>{name}</button>;
    })}</div>
  );
  const quick = "h-8 rounded-md border border-input bg-background px-1.5 text-xs text-foreground";
  /** What the folded filters are set to, each with a way to drop it. */
  const range = (a: string, b: string) => <bdi dir="ltr">{a || "…"} – {b || "…"}</bdi>;
  const chips: [string, ReactNode, (keyof Filters)[]][] = ([
    ["symbol", <bdi dir="ltr">{filters.symbol}</bdi>, ["symbol"]],
    ["liquidated", filters.result === "liquidated" && say("Liquidated"), ["result"]],
    ["exchange", isOn(filters.exchange) && <span className="capitalize">{filters.exchange === "manual" ? say("Manual") : filters.exchange}</span>, ["exchange"]],
    ["plan", isOn(filters.plan) && <>{say("On plan?")} {filters.plan === "yes" ? say("Yes") : filters.plan === "no" ? say("No") : say("Not marked")}</>, ["plan"]],
    ["mood", isOn(filters.mood) && <>{say("Mood")}: {say(filters.mood)}</>, ["mood"]],
    ["notes", isOn(filters.notes) && (filters.notes === "with" ? say("With a note") : say("Without a note")), ["notes"]],
    ["tagged", isOn(filters.tagged) && (filters.tagged === "yes" ? say("With a tag") : say("Without a tag")), ["tagged"]],
    ["tags", filters.tags && <>{t("trades.tags")}: <bdi>{filters.tags.split(",").map(x => say(x.trim())).join(", ")}</bdi></>, ["tags"]],
    ["value", (filters.valueMin || filters.valueMax) && <>{say("Position value")}: {range(filters.valueMin, filters.valueMax)}</>, ["valueMin", "valueMax"]],
    ["leverage", (filters.leverageMin || filters.leverageMax) && <>{t("trades.leverage")}: {range(filters.leverageMin, filters.leverageMax)}</>, ["leverageMin", "leverageMax"]],
    ["pnl", (filters.pnlMin || filters.pnlMax) && <>{t("trades.pnlRange")}: {range(filters.pnlMin, filters.pnlMax)}</>, ["pnlMin", "pnlMax"]],
  ] as [string, ReactNode, (keyof Filters)[]][]).filter(([k, shown]) => (k === "symbol" ? filters.symbol : shown));
  const drop = (keys: (keyof Filters)[]) => { setFilters(prev => ({ ...prev, ...Object.fromEntries(keys.map(k => [k, ""])) })); setPage(1); };
  const empty = overview?.total === 0;

  return (
    <div className="space-y-3 pb-10">
      <PageHead icon={ListOrdered} title={t("nav.trades")} question={overview && overview.total > 0 ? (
            <>
              <span className="font-semibold text-foreground">{say("Trades imported: {n}", { n: overview.total.toLocaleString("en-US") })}</span>
              {overview.kinds.length > 0 && <> · {overview.kinds.slice().sort((a, b) => b.n - a.n).map(k => `${kindName(k.key)} ${k.n.toLocaleString("en-US")}`).join(" · ")}</>}
              {overview.first && overview.last && <> · {when(overview.first, { month: "short", year: "numeric" })} – {when(overview.last, { month: "short", year: "numeric" })}</>}
            </>
          ) : t("trades.subtitle")}>
        <div className="flex flex-wrap items-center gap-2">
          <DateChooser value={timeRange} onChange={setTimeRange} />
          <Button size="sm" className="gap-1.5" onClick={addTrade}>
            <Plus className="h-4 w-4" />
            {tx("add")}
          </Button>
        </div>
      </PageHead>
      <TradeForm open={formOpen} onOpenChange={setFormOpen} trade={editing} onSaved={showSaved} />

      {empty ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-10 text-center">
          <ListOrdered aria-hidden className="h-8 w-8 text-primary" />
          <p className="font-semibold">{say("Your trades will be listed here")}</p>
          <p className="max-w-md text-sm text-muted-foreground">{say("Bring them in from your exchange or a file, or add the first one by hand.")}</p>
          <Button asChild size="sm"><Link href="/import">{t("nav.import")}</Link></Button>
        </div>
      ) : <>
      <section className="space-y-3 rounded-xl border border-border bg-card px-4 py-2.5">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
          <div className="relative min-w-40 flex-1 lg:max-w-56">
            <Search aria-hidden className="absolute start-2.5 top-2 h-4 w-4 text-muted-foreground" />
            <Input aria-label={t("trades.asset")} placeholder={t("trades.searchAsset")} className="h-8 ps-9 text-xs" list="trade-coins" value={filters.asset} onChange={e => updateFilter("asset", e.target.value)} />
            <datalist id="trade-coins">{overview?.coins.map(c => <option key={c.key} value={c.key}>{say("Trades: {n}", { n: c.n })}</option>)}</datalist>
          </div>
          <Field label={say("Result")}>{inList("result", [["won", say("Won")], ["lost", say("Lost")], ["open", say("Still open")]])}</Field>
          <Field label={t("trades.direction")}>{inList("direction", [["long", t("trades.long")], ["short", t("trades.short")]])}</Field>
          {(overview?.kinds.length ?? 0) > 1 && <Field label={t("trades.instrumentType")}>
            <select aria-label={t("trades.instrumentType")} value={filters.instrumentType} onChange={e => updateFilter("instrumentType", e.target.value)} className={quick}>
              <option value="">{t("trades.allTypes")}</option>
              {overview!.kinds.map(k => <option key={k.key} value={k.key}>{kindName(k.key)} ({k.n})</option>)}
              {filters.instrumentType === "futures" && <option value="futures">{say("Futures")}</option>}
            </select>
          </Field>}
          <Field label={say("Held for")}>
            <select aria-label={say("Held for")} value={filters.held} onChange={e => updateFilter("held", e.target.value)} className={quick}>
              {([["", say("Any time")], ["hour", say("Under 1 hour")], ["day", say("1 to 24 hours")], ["week", say("1 to 7 days")], ["longer", say("Over 7 days")]]).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
            </select>
          </Field>
          <Button variant={showFilters ? "secondary" : "outline"} size="sm" className="h-8 gap-1.5" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
            <SlidersHorizontal className="h-3.5 w-3.5" />{say("More")}{showFilters ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </Button>
          {activeFilterCount > 0 && <button type="button" onClick={clearFilters} className="inline-flex h-8 items-center gap-1 text-xs text-primary hover:underline"><X className="h-3 w-3" />{t("trades.clearFilters")}</button>}
        </div>
        {chips.length > 0 && <div className="flex flex-wrap gap-1.5">{chips.map(([k, shown, keys]) => (
          <button key={k} type="button" onClick={() => drop(keys)} title={say("Remove this filter")} className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-0.5 pe-1.5 ps-2.5 text-xs font-semibold text-primary hover:bg-primary/20">{shown}<X aria-hidden className="h-3 w-3" /></button>
        ))}</div>}
        {showFilters && (
          <div className="grid grid-cols-1 gap-4 border-t border-border pb-1.5 pt-3 md:grid-cols-2 lg:grid-cols-4">
            <Pick wide label={t("trades.exchange")} all={t("trades.allExchanges")} value={filters.exchange} onChange={v => updateFilter("exchange", v)}
              options={overview?.exchanges.map(x => [x.key, `${x.key === "manual" ? say("Manual") : x.key[0].toUpperCase() + x.key.slice(1)} (${x.n})`] as [string, string]) ?? []} />
            <Pick wide label={say("On plan?")} all={say("All trades")} value={filters.plan} onChange={v => updateFilter("plan", v)}
              options={[["yes", say("Yes")], ["no", say("No")], ["none", say("Not marked")]]} />
            <Pick wide label={say("Mood")} all={say("Any mood")} value={filters.mood} onChange={v => updateFilter("mood", v)}
              options={["focused", "confident", "neutral", "distracted", "anxious"].map(m => [m, say(m[0].toUpperCase() + m.slice(1))] as [string, string])} />
            <Pick wide label={say("Notes")} all={say("All trades")} value={filters.notes} onChange={v => updateFilter("notes", v)}
              options={[["with", say("With a note")], ["without", say("Without a note")]]} />
            <Pick wide label={say("With a tag?")} all={say("All trades")} value={filters.tagged} onChange={v => updateFilter("tagged", v)}
              options={[["yes", say("Yes")], ["no", say("No")]]} />

            <div className="space-y-1.5">
              <label className="text-sm font-medium">{say("Position value")}</label>
              <div className="flex gap-2">
                <Input type="number" min={0} placeholder={say("From")} value={filters.valueMin} onChange={(e) => updateFilter("valueMin", e.target.value)} />
                <Input type="number" min={0} placeholder={say("To")} value={filters.valueMax} onChange={(e) => updateFilter("valueMax", e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">{t("trades.leverageRange")}</label>
              <div className="flex gap-2">
                <Input
                  type="number"
                  placeholder={t("trades.leverageMin")}
                  value={filters.leverageMin}
                  onChange={(e) => updateFilter("leverageMin", e.target.value)}
                  className="w-full"
                  min={1}
                />
                <Input
                  type="number"
                  placeholder={t("trades.leverageMax")}
                  value={filters.leverageMax}
                  onChange={(e) => updateFilter("leverageMax", e.target.value)}
                  className="w-full"
                  min={1}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">{t("trades.pnlRange")}</label>
              <div className="flex gap-2">
                <Input
                  type="number"
                  placeholder={t("trades.pnlMin")}
                  value={filters.pnlMin}
                  onChange={(e) => updateFilter("pnlMin", e.target.value)}
                  className="w-full"
                />
                <Input
                  type="number"
                  placeholder={t("trades.pnlMax")}
                  value={filters.pnlMax}
                  onChange={(e) => updateFilter("pnlMax", e.target.value)}
                  className="w-full"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">{t("trades.tags")}</label>
              <Input
                placeholder={t("trades.tagsPlaceholder")}
                value={filters.tags}
                onChange={(e) => updateFilter("tags", e.target.value)}
              />
            </div>
            <Pick wide label={say("Result")} all={say("All results")} value={filters.result} onChange={v => updateFilter("result", v)}
              options={[["won", say("Won")], ["lost", say("Lost")], ["liquidated", say("Liquidated")], ["open", say("Still open")]]} />
          </div>
        )}
        {displayCurrency() !== "USD" && (filters.pnlMin || filters.pnlMax || filters.valueMin || filters.valueMax) && <p className="text-xs text-muted-foreground">{say("Amounts in filters are in US dollars.")}</p>}
      </section>

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-3">
          {st && st.closedTrades > 0 && <Summary st={st} items={items} from={timeRange.from} to={timeRange.to} />}
          <section className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
              <h2 className="text-sm font-semibold">{data && overview ? say("Showing {n} of {total} trades", { n: data.total.toLocaleString("en-US"), total: overview.total.toLocaleString("en-US") }) : " "}</h2>
              {!daily && <button type="button" onClick={() => { setSort({ key: "opened", dir: "desc" }); setPage(1); }} className="text-xs font-semibold text-primary hover:underline">{say("Back to day by day")}</button>}
            </div>
          {/* Phone: one easy card per trade. Wider screens: the full table. */}
          <ul className="md:hidden divide-y divide-border">
            {isLoading ? Array.from({ length: 5 }, (_, i) => <li key={i} className="p-4"><Skeleton className="h-12 w-full" /></li>)
              : trades.length === 0 ? <li className="text-center py-12 text-sm text-muted-foreground">{t("trades.noResults")}</li>
              : trades.map(trade => {
                const long = ["buy", "long", "open_long"].includes(trade.direction);
                const net = trade.realizedPnl != null && !trade.isOpen ? trade.realizedPnl - trade.fees : null;
                return (
                  <li key={trade.id} className="flex items-center gap-1 pe-2">
                    <Link href={`/trade/${trade.id}`} className="flex-1 min-w-0 flex items-center justify-between gap-3 px-4 py-3 active:bg-muted/60">
                      <span className="min-w-0 space-y-1">
                        <span className="flex items-center gap-2">
                          <CoinLogo symbol={trade.symbol} size={20} className="" /><bdi dir="ltr" className="font-semibold truncate">{trade.symbol}</bdi>
                          <Badge variant={long ? "default" : "destructive"} className="uppercase text-[10px] shrink-0">{t(["buy", "long", "open_long"].includes(trade.direction) ? "trades.long" : "trades.short")}</Badge>
                          {(trade.leverage ?? 1) > 1 && <bdi dir="ltr" className="text-xs text-muted-foreground shrink-0">{trade.leverage}×</bdi>}
                        </span>
                        <span className="block text-xs text-muted-foreground"><bdi>{when(trade.timestamp, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</bdi> · <span className="capitalize">{trade.exchange}</span></span>
                      </span>
                      <span className="text-end shrink-0 space-y-1">
                        {net == null ? <Badge variant="outline">{t("trades.open")}</Badge>
                          : <bdi dir="ltr" className={`block font-semibold tabular-nums ${moneyTone(net)}`}>{tinted(net)}</bdi>}
                        {!trade.isOpen && <span className="block text-xs text-muted-foreground">{formatDuration(trade.durationMinutes, false, t("trades.open"))}</span>}
                      </span>
                    </Link>
                    {trade.addedByHand && <TradeActions trade={trade} onEdit={editTrade} />}
                  </li>
                );
              })}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs text-muted-foreground"><tr>
                {sortHead(["opened", say("Opened")], ["held", t("trades.duration")])}
                {sortHead(["symbol", say("Coin")])}
                {sortHead(["value", say("Amount")], ["side", t("trades.direction")])}
                <th className={HEAD}>{t("trades.entryExit")}</th>
                {sortHead(["net", say("Net P&L")])}
                {sortHead(["fees", t("trades.fees")])}
                <th className={HEAD}>{say("Tags and note")}</th>
                <th className={HEAD}><span className="sr-only">{tx("edit")}</span></th>
              </tr></thead>
              <tbody>
                {isLoading ? Array.from({ length: 6 }, (_, i) => <tr key={i}><td colSpan={8} className="px-4 py-3"><Skeleton className="h-6 w-full" /></td></tr>)
                  : trades.length === 0 ? (
                    <tr><td colSpan={8} className="space-y-2 px-4 py-12 text-center text-muted-foreground"><p>{t("trades.noResults")}</p>{activeFilterCount > 0 && <button type="button" onClick={clearFilters} className="font-semibold text-primary hover:underline">{t("trades.clearFilters")}</button>}</td></tr>
                  ) : trades.map((trade, i) => (
                    <Fragment key={trade.id}>
                      {daily && trade.day !== trades[i - 1]?.day && <DayHead day={trade.day} sum={days.get(trade.day)} />}
                      <TradeRow trade={trade} timeOnly={daily} usedTags={usedTags} onOpen={() => go(`/trade/${trade.id}`)} onEdit={editTrade} />
                    </Fragment>
                  ))}
              </tbody>
            </table>
          </div>
          {(data?.total ?? 0) > 20 && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 border-t border-border text-sm">
              <label className="flex items-center gap-2 text-muted-foreground">
                {say("Rows on a page")}
                <select value={limit} onChange={e => { setLimit(Number(e.target.value)); setPage(1); }} className="h-8 rounded-md border border-input bg-background px-2 text-foreground">
                  {[20, 50, 100, 250].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => setPage(1)} disabled={page === 1}>{say("First")}</Button>
                <Button variant="ghost" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>{t("trades.previous")}</Button>
                <span className="px-2 text-muted-foreground tabular-nums">{page} / {totalPages}</span>
                <Button variant="ghost" size="sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>{t("trades.next")}</Button>
                <Button variant="ghost" size="sm" onClick={() => setPage(totalPages)} disabled={page >= totalPages}>{say("Last")}</Button>
              </div>
            </div>
          )}
          </section>
        </div>
        <aside className="min-w-0 space-y-3 xl:sticky xl:top-14">{items.length > 0 && <TradesAside items={items} by={by} onBy={setBy} onGroup={pickGroup} onTag={tag => updateFilter("tags", tag)} onUntagged={() => updateFilter("tagged", "no")} />}</aside>
      </div>
      </>}
    </div>
  );
}

const HEAD = "px-2 py-2 text-start font-medium first:ps-4 last:pe-4", CELL = "px-2 py-1.5 align-top first:ps-4 last:pe-4";
const Field = ({ label, children }: { label: string; children: ReactNode }) => <div className="space-y-1"><div className="text-[10px] text-muted-foreground">{label}</div>{children}</div>;

/** The answer first: what these trades gave, step by step, and the three things that made it. */
function Summary({ st, items, from, to }: { st: NonNullable<NarrativeResponse["stats"]>; items: ListedTrade[]; from: string; to: string }) {
  const { t, lang } = useI18n(), n = (x: number) => x.toLocaleString("en-US");
  const done = useMemo(() => items.flatMap(x => (x.netPnl == null ? [] : [{ day: x.day, net: x.netPnl }])), [items]);
  const steps = useMemo(() => stepsFor(done.map(x => x.day), from, to, lang), [done, from, to, lang]), top = useMemo(() => ends(items), [items]);
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="grid items-center gap-x-6 gap-y-3 lg:grid-cols-[minmax(11rem,15rem)_minmax(0,1fr)]">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{say("What these trades gave you, after fees")}</p>
          <p className="text-3xl font-bold leading-tight"><Amount v={st.netPnl} /></p>
          <p className="text-xs text-muted-foreground">{say("Finished: {n}", { n: n(st.closedTrades) })}{st.openTrades > 0 && <> · {say("Still open: {n}", { n: n(st.openTrades) })}</>}{st.avgLeverage > 1.5 && <> · {say("Average leverage: {x}", { x: `\u2066${st.avgLeverage.toFixed(1)}×\u2069` })}</>}</p>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Tile label={t("trades.statWinRate")} value={percent(st.winRate.toFixed(0))} note={say("{w} won, {l} lost", { w: n(st.winners), l: n(st.losers) })} />
          <Tile label={say("Average win and loss")} value={<span className="flex flex-wrap items-baseline gap-x-1.5">{st.avgWin == null ? "–" : <Amount v={st.avgWin} />}<span className="font-normal text-muted-foreground">/</span>{st.avgLoss == null ? "–" : <Amount v={st.avgLoss} />}</span>}
            note={st.avgWin != null && st.avgLoss ? say("a win brings {x} times a loss", { x: (st.avgWin / -st.avgLoss).toFixed(1) }) : undefined} />
          <Tile label={t("trades.fees")} value={<Fees fees={st.totalFees} parts={st.feeParts}><Amount v={-st.totalFees} /></Fees>} note={<>{say("{a} for each trade", { a: `\u2066${amt(st.totalFees / st.closedTrades)}\u2069` })}{st.liquidated > 0 && <> · {say("Liquidated: {n}", { n: n(st.liquidated) })}</>}</>} />
        </div>
      </div>
      {steps.keys.length > 1 && <StepBars values={netBy(done, steps)} steps={steps} name={say("Net P&L")} className="h-10" />}
      {top.others >= 15 && <p className="text-xs text-muted-foreground"><Fill text={say("Your {n} best trades gave {a}. The other {m} together: {b}.")} parts={{ n: top.few, a: <Amount v={top.top} className="font-semibold" />, m: n(top.others), b: <Amount v={top.rest} className="font-semibold" /> }} /></p>}
    </section>
  );
}

/** A day of the list, with what all its trades gave (also those on another page) in the result column. */
const DayHead = ({ day, sum }: { day: string; sum?: { n: number; net: number | null } }) => (
  <tr className="border-b border-border/50 bg-muted/40 text-xs">
    <td colSpan={4} className="py-1.5 pe-2 ps-4">
      <Link href={`/day/${day}`} className="font-semibold hover:text-primary hover:underline">{when(`${day}T12:00:00`, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</Link>
      {sum && <span className="ms-2 text-muted-foreground">{say("Trades: {n}", { n: sum.n })}</span>}
    </td>
    <td colSpan={4} className="px-2 py-1.5">{sum?.net != null && <Amount v={sum.net} className="text-sm font-bold" />}</td>
  </tr>
);

function TradeRow({ trade, timeOnly, usedTags, onOpen, onEdit }: { trade: TradeItem; timeOnly: boolean; usedTags: string[]; onOpen: () => void; onEdit: (trade: EditableTrade) => void }) {
  const { t } = useI18n(), net = trade.isOpen ? null : trade.netPnl ?? null, own = net == null ? null : settleAmount(trade);
  // Binance does not say which leverage a past trade used.
  const unknown = (trade.leverage ?? 1) <= 1 && /futures|margin/.test(trade.instrumentType) && !trade.addedByHand;
  return (
    <tr className="group border-b border-border/50 last:border-0 hover:bg-muted/40" {...hover(() => tradeTip(trade))} {...press(onOpen)}>
      <td className={cn(CELL, "whitespace-nowrap")}>
        {timeOnly ? when(trade.timestamp, { timeStyle: "short" }) : when(trade.timestamp, { dateStyle: "medium" })}
        <span className="block text-[11px] leading-4 text-muted-foreground">{!timeOnly && <>{when(trade.timestamp, { timeStyle: "short" })} · </>}{trade.isOpen ? say("Still open") : formatDuration(trade.durationMinutes, false, t("trades.open"))}</span>
      </td>
      <td className={cn(CELL, "whitespace-nowrap")}>
        <span className="flex items-center gap-2"><CoinLogo symbol={trade.symbol} size={22} />
          <span className="leading-tight"><Link href={`/trade/${trade.id}`} className="font-semibold text-primary hover:underline"><bdi dir="ltr">{trade.symbol}</bdi></Link>
            <span className="block text-[11px] text-muted-foreground"><span className="capitalize">{trade.exchange === "manual" ? say("Manual") : trade.exchange}</span> · {say(trade.instrumentType)}</span></span></span>
      </td>
      <td className={CELL} title={unknown ? say("The exchange did not give the leverage of this trade.") : undefined}><AmountSide value={trade.positionSize * trade.entryPrice} side={t(isLong(trade.direction) ? "trades.long" : "trades.short")} leverage={trade.leverage} size={trade.positionSize} coin={trade.asset} /></td>
      <td className={cn(CELL, "text-xs tabular-nums")}><span className="block">{price(trade.entryPrice)}</span>{trade.exitPrice != null && <span className="block text-muted-foreground">{price(trade.exitPrice)}</span>}</td>
      <td className={cn(CELL, "whitespace-nowrap leading-tight")}>
        {net == null ? <Badge variant="outline" className="text-[10px]">{t("trades.open")}</Badge> : <Amount v={net} className="font-semibold" />}
        {own && Number.isFinite(own.amount) && own.coin !== displayCurrency() && <bdi dir="ltr" className={cn("block text-[10px]", moneyTone(own.amount))} title={say("In the coin this trade settled in")}>{settleText(own)}</bdi>}
      </td>
      <td className={cn(CELL, "whitespace-nowrap text-muted-foreground")}><Fees fees={trade.fees} parts={trade.feeParts} funding={trade.funding}>{amt(trade.fees)}</Fees>{trade.liquidated && <Liquidated className="ms-1.5" />}</td>
      <td className={CELL}><TradeNotes id={trade.id} symbol={trade.symbol} tags={trade.tags} note={trade.remarks} suggestions={usedTags} /></td>
      <td className={cn(CELL, "py-1")}>{trade.addedByHand && <TradeActions trade={trade} onEdit={onEdit} />}</td>
    </tr>
  );
}

/** One drop-down filter. "all" stands for no choice. */
function Pick({ label, all, value, onChange, options, wide }: { label: string; all: string; value: string; onChange: (v: string) => void; options: [string, string][]; wide?: boolean }) {
  return (
    <div className={`min-w-0 space-y-1.5 ${wide ? "" : "md:w-[8.5rem]"}`}>
      <label className="text-sm font-medium">{label}</label>
      <Select value={value || "all"} onValueChange={onChange}>
        <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{all}</SelectItem>
          {options.map(([k, name]) => <SelectItem key={k} value={k}>{name}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}
