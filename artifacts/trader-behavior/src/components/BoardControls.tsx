import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { CalendarDays, ChevronDown, GitCompareArrows, Search, SlidersHorizontal, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CoinLogo } from "@/components/CoinLogo";
import { useBoardText } from "@/lib/board-text";
import { say } from "@/lib/say";
import { EXCHANGE } from "@/lib/coverage";
import { cn } from "@/lib/utils";

/**
 * The dashboard's one row of controls: find a coin, set all five cards at once, filter, and
 * choose what each card is compared with. Everything under it follows.
 */
export interface BoardFilter { q: string; exchange: string; market: string; side: string }
export type Compare = "before" | "year" | "none";
export interface Choices { coins: string[]; exchanges: string[]; markets: string[] }

export const NO_FILTER: BoardFilter = { q: "", exchange: "", market: "", side: "" };
const KEYS = Object.keys(NO_FILTER) as (keyof BoardFilter)[];
export const isFiltered = (f: BoardFilter) => KEYS.some(k => f[k]);

/** Ready-made sets of five periods. The first is the usual one. */
export const PERIOD_SETS: { name: string; tiles: string[] }[] = [
  { name: "Standard", tiles: ["today", "yesterday", "last7", "month", "lastMonth"] },
  { name: "Last 5 weeks", tiles: ["week", "lastWeek", "week-2", "week-3", "week-4"] },
  { name: "Last 5 months", tiles: ["month", "lastMonth", "month-2", "month-3", "month-4"] },
  { name: "Last 5 quarters", tiles: ["quarter", "lastQuarter", "quarter-2", "quarter-3", "quarter-4"] },
  { name: "Short to long", tiles: ["last7", "last30", "quarter", "year", "lastYear"] },
];

/** The filter lives in the address, so a refresh or a shared link keeps it, and a new visit starts with every trade. */
export function useBoardFilter() {
  const [filter, setFilter] = useState<BoardFilter>(() => {
    const p = new URLSearchParams(window.location.search);
    return { q: p.get("q") ?? "", exchange: p.get("exchange") ?? "", market: p.get("market") ?? "", side: p.get("side") ?? "" };
  });
  const save = (next: BoardFilter) => {
    setFilter(next);
    const p = new URLSearchParams(window.location.search);
    for (const k of KEYS) if (next[k]) p.set(k, next[k]); else p.delete(k);
    const s = p.toString();
    window.history.replaceState(window.history.state, "", window.location.pathname + (s ? `?${s}` : "") + window.location.hash);
  };
  return [filter, save] as const;
}

const COMPARE_STORE = "tb_board_compare";
export function useCompare() {
  const [c, setC] = useState<Compare>(() => {
    const v = localStorage.getItem(COMPARE_STORE);
    return v === "year" || v === "none" ? v : "before";
  });
  const save = (v: Compare) => { setC(v); if (v === "before") localStorage.removeItem(COMPARE_STORE); else localStorage.setItem(COMPARE_STORE, v); };
  return [c, save] as const;
}

const BOX = "h-9 rounded-lg border border-border bg-card text-sm hover:border-primary/60 focus-within:ring-2 focus-within:ring-primary/40";

/** The same rule as the server's: a coin is found by how its name starts. */
const plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^10{3,}(?=[A-Z])/, "");

export function CoinSearch({ value, coins, onChange, className }: { value: string; coins: string[]; onChange: (q: string) => void; className?: string }) {
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const list = useId();
  useEffect(() => setText(value), [value]);
  // Waits for a pause in typing, so each letter is not a new request.
  useEffect(() => {
    if (text.trim() === value) return;
    const wait = setTimeout(() => onChange(text.trim()), 350);
    return () => clearTimeout(wait);
  }, [text]);
  const hits = coins.filter(c => plain(c).startsWith(plain(text))).slice(0, 8);
  const pick = (c: string) => { setText(c); onChange(c); setOpen(false); setAt(-1); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); setOpen(true);
      if (hits.length) setAt(i => (i < 0 ? (e.key === "ArrowDown" ? 0 : hits.length - 1) : (i + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length));
    } else if (e.key === "Enter") { if (open && hits[at]) pick(hits[at]); else { onChange(text.trim()); setOpen(false); } }
    else if (e.key === "Escape") { setOpen(false); setAt(-1); }
  };
  const showing = open && hits.length > 0;
  return (
    <div className={cn("relative flex-1 min-w-44 max-w-xs", className)}>
      <label className={cn(BOX, "flex items-center gap-2 px-2.5 cursor-text")}>
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input value={text} dir="auto" placeholder={say("Search a coin")} aria-label={say("Search a coin")} maxLength={30} autoComplete="off" spellCheck={false}
          role="combobox" aria-expanded={showing} aria-controls={list} aria-activedescendant={showing && at >= 0 ? `${list}-${at}` : undefined}
          onChange={e => { setText(e.target.value); setOpen(true); setAt(-1); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={onKey}
          className="w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground" />
        {text && <button type="button" aria-label={say("Clear search")} onClick={() => { setText(""); onChange(""); }} className="rounded p-0.5 text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" /></button>}
      </label>
      {showing && (
        <ul id={list} role="listbox" className="absolute z-40 mt-1 w-full max-h-72 overflow-auto rounded-lg border border-border bg-popover text-popover-foreground shadow-lg p-1">
          {hits.map((c, i) => (
            // Pressing must not take the focus first: the list closes when the box loses it.
            <li key={c} id={`${list}-${i}`} role="option" aria-selected={at === i} onMouseDown={e => { e.preventDefault(); pick(c); }} onMouseEnter={() => setAt(i)}
              className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-sm cursor-pointer", at === i && "bg-muted")}>
              <CoinLogo symbol={c} size={20} /><bdi dir="ltr">{c}</bdi>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Picker({ icon, label, value, onChange, className, children }: { icon: ReactNode; label: string; value: string; onChange: (v: string) => void; className?: string; children: ReactNode }) {
  return (
    <label className={cn(BOX, "relative flex items-center gap-2 ps-2.5 cursor-pointer max-md:h-12 max-md:flex-1", className)}>
      {icon}
      <span className="text-muted-foreground whitespace-nowrap max-md:self-start max-md:pt-1.5 max-md:text-[11px] max-md:leading-4">{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)} className="h-full appearance-none bg-transparent font-medium outline-none cursor-pointer pe-8 max-md:absolute max-md:inset-0 max-md:w-full max-md:truncate max-md:ps-9! max-md:pt-4!">{children}</select>
      <ChevronDown className="h-4 w-4 absolute end-2.5 pointer-events-none text-muted-foreground" />
    </label>
  );
}

function Choice({ title, value, options, onChange }: { title: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-xs text-muted-foreground mb-1.5">{title}</legend>
      <div className="flex flex-wrap gap-1.5">
        {([["", say("All")], ...options] as [string, string][]).map(([v, l]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
            className={cn("rounded-full border px-2.5 py-0.5 text-xs", value === v ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted")}>{l}</button>
        ))}
      </div>
    </fieldset>
  );
}

export default function BoardControls({ tiles, onTiles, filter, onFilter, compare, onCompare, choices }: {
  tiles: string[]; onTiles: (ids: string[]) => void;
  filter: BoardFilter; onFilter: (f: BoardFilter) => void;
  compare: Compare; onCompare: (c: Compare) => void;
  choices: Choices | undefined;
}) {
  const tx = useBoardText();
  const set = PERIOD_SETS.findIndex(s => s.tiles.join() === tiles.join());
  const marketLabel = (m: string) => (m === "spot" || m === "futures" || m === "options" ? tx(m) : m === "margin" ? say("Margin") : m);
  const exchangeLabel = (x: string) => (x === "manual" ? tx("manual") : EXCHANGE[x] ?? x);
  const chosen: [keyof BoardFilter, string][] = [];
  if (filter.exchange) chosen.push(["exchange", exchangeLabel(filter.exchange)]);
  if (filter.market) chosen.push(["market", marketLabel(filter.market)]);
  if (filter.side) chosen.push(["side", filter.side === "long" ? tx("long") : tx("short")]);
  // On a phone the search and the comparison are inside Filter, so the numbers come sooner.
  const search = (className: string) => <CoinSearch className={className} value={filter.q} coins={choices?.coins ?? []} onChange={q => onFilter({ ...filter, q })} />;
  const versus = (className: string) => (
    <Picker className={className} icon={<GitCompareArrows className="h-4 w-4 text-primary" />} label={say("Compare with")} value={compare} onChange={v => onCompare(v as Compare)}>
      {([["before", "Previous period"], ["year", "Same dates last year"], ["none", "Nothing"]] as const).map(([v, l]) => <option key={v} value={v} className="bg-popover text-popover-foreground">{say(l)}</option>)}
    </Picker>
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={say("Dashboard controls")}>
        {search("max-md:hidden")}
        <Picker icon={<CalendarDays className="h-4 w-4 text-primary" />} label={say("Periods")} value={String(set)} onChange={v => { if (v !== "-1") onTiles(PERIOD_SETS[Number(v)].tiles); }}>
          {set < 0 && <option value="-1" className="bg-popover text-popover-foreground">{say("My own")}</option>}
          {PERIOD_SETS.map((s, i) => <option key={s.name} value={i} className="bg-popover text-popover-foreground">{say(s.name)}</option>)}
        </Picker>
        <Popover>
          <PopoverTrigger className={cn(BOX, "flex items-center gap-2 px-2.5 font-medium max-md:h-12", chosen.length > 0 && "border-primary text-primary", filter.q && "max-md:border-primary max-md:text-primary")}>
            <SlidersHorizontal className="h-4 w-4" />{say("Filter")}
            {chosen.length > 0 && <span className="rounded-full bg-primary text-primary-foreground text-[11px] leading-4 min-w-4 px-1 text-center">{chosen.length}</span>}
          </PopoverTrigger>
          <PopoverContent align="start" className="space-y-4">
            {search("max-w-none md:hidden")}
            {versus("md:hidden")}
            <Choice title={tx("g_exchange")} value={filter.exchange} options={(choices?.exchanges ?? []).map(x => [x, exchangeLabel(x)])} onChange={exchange => onFilter({ ...filter, exchange })} />
            <Choice title={tx("g_market")} value={filter.market} options={(choices?.markets ?? []).map(m => [m, marketLabel(m)])} onChange={market => onFilter({ ...filter, market })} />
            <Choice title={tx("g_side")} value={filter.side} options={[["long", tx("long")], ["short", tx("short")]]} onChange={side => onFilter({ ...filter, side })} />
          </PopoverContent>
        </Popover>
        {versus("max-md:hidden")}
      </div>
      {/* The search box shows its own coin, so on a computer this line is for the other filters. */}
      {(chosen.length > 0 || filter.q) && (
        <div className={cn("flex flex-wrap items-center gap-1.5 text-xs", !chosen.length && "md:hidden")}>
          <span className="text-muted-foreground">{say("Showing only")}</span>
          {filter.q && <Chip className="md:hidden" onClear={() => onFilter({ ...filter, q: "" })}><bdi>{filter.q}</bdi></Chip>}
          {chosen.map(([k, l]) => <Chip key={k} onClear={() => onFilter({ ...filter, [k]: "" })}>{l}</Chip>)}
          <button type="button" onClick={() => onFilter(NO_FILTER)} className="text-primary hover:underline ms-1">{say("Show all trades")}</button>
        </div>
      )}
    </div>
  );
}

function Chip({ children, onClear, className }: { children: ReactNode; onClear: () => void; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 ps-2 pe-1 py-0.5 font-medium", className)}>
      {children}
      <button type="button" aria-label={say("Remove this filter")} onClick={onClear} className="rounded-full p-0.5 hover:bg-primary/20"><X className="h-3 w-3" /></button>
    </span>
  );
}
