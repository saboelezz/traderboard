import { useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import DateInputs from "@/components/DateInputs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { dateKeyName, datesOf, daysText, localDay, named, rangeName, step, type DateKey, type DateRange } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { later, Meanwhile } from "@/lib/later";
import { say } from "@/lib/say";
import { sameDates } from "@/lib/use-dates";
import { cn } from "@/lib/utils";

/**
 * The one way to choose dates on the site: ready-made periods, any first and last day from a calendar or typed,
 * and arrows to the period before and after. Pages keep the choice with useDates (lib/use-dates.ts).
 */
const GROUPS: { title: string; keys: DateKey[] }[] = [
  { title: "Up to today", keys: ["today", "last7", "last30", "last90", "last365", "all"] },
  { title: "Running now", keys: ["week", "month", "quarter", "year"] },
  { title: "Finished", keys: ["yesterday", "lastWeek", "lastMonth", "lastQuarter", "lastYear"] },
];
/** Periods only some pages have, such as "Last 8 weeks" on a statement. */
export interface ExtraDates { title: string; items: { name: string; range: DateRange }[] }

const noon = (d: string) => new Date(d + "T12:00:00");

/** The calendar is large and stands on nearly every page, so it comes only when the mouse, a finger or the Tab key is on its button. */
const bring = () => import("@/components/ui/calendar"), soon = () => void bring().catch(() => {});
const Calendar = later(() => bring().then(m => ({ default: m.Calendar })));

export default function DateChooser({ value, onChange, name, extra, without = [], look = "bar", arrows = look === "bar", className }: {
  value: DateRange; onChange: (r: DateRange) => void; name?: string; extra?: ExtraDates; without?: DateKey[];
  /** "bar" at the top of a page; "card" on a dashboard card; "tile" on a card's coloured head. */
  look?: "bar" | "card" | "tile"; arrows?: boolean; className?: string;
}) {
  const { dir } = useI18n();
  const [open, setOpen] = useState(false);
  // The first day clicked in the calendar, and the one under the mouse while the last is still to be chosen.
  const [first, setFirst] = useState<string | null>(null), [over, setOver] = useState<string | null>(null);
  const show = (on: boolean) => { setOpen(on); setFirst(null); setOver(null); };
  const choose = (r: DateRange) => { onChange(r); show(false); };
  const click = (d: Date) => {
    const day = localDay(d);
    if (!first) return setFirst(day);
    const [from, to] = [first, day].sort();
    choose(named(from, to));
  };
  const [a, b] = first ? [first, over ?? first].sort() : [value.from, value.to];
  /** On a card the calendar sign makes room for a long name, so the name is never cut. */
  const long = (s: string) => look === "tile" && s.length > 12;
  const title = name ?? rangeName(value), days = value.preset === "all" ? "" : daysText(value);
  const today = localDay();

  const arrow = (by: 1 | -1) => {
    const to = step(value, by), Icon = by < 0 ? ChevronLeft : ChevronRight, label = by < 0 ? say("Previous period") : say("Next period");
    return (
      <button type="button" onClick={() => to && onChange(to)} disabled={!to} aria-label={label} title={to ? `${label}: ${rangeName(to)}` : label}
        className="btn btn-outline grid h-9 w-9 max-md:h-10 max-md:w-10 shrink-0 place-items-center rounded-full disabled:opacity-35"><Icon aria-hidden className="h-4 w-4 rtl:rotate-180" /></button>
    );
  };
  const item = (label: string, on: boolean, r: DateRange) => (
    <button key={label} type="button" aria-pressed={on} onClick={() => choose(r)}
      className={cn("rounded-full px-3 py-1 max-md:min-h-10 max-md:text-[13px] text-start text-xs font-medium transition-colors", on ? "bg-primary text-primary-foreground" : "hover:bg-primary/12 hover:text-primary")}>{label}</button>
  );

  return (
    <div className={cn("flex min-w-0 max-w-full items-center gap-1.5", className)}>
      {arrows && arrow(-1)}
      <Popover open={open} onOpenChange={show}>
        <PopoverTrigger onPointerEnter={soon} onFocus={soon} aria-label={`${say("Choose dates")}: ${title}${days && days !== title ? `, ${days}` : ""}`} title={say("Choose dates")}
          className={cn("min-w-0 text-start transition-colors", look === "bar"
            ? "btn btn-outline inline-flex h-9 max-md:h-10 items-center gap-2 rounded-full px-4 max-md:px-3 text-sm"
            : cn("flex w-full items-center gap-1.5 rounded-lg border px-2 py-1 font-semibold", look === "tile" ? "border-white/40 bg-white/15 hover:bg-white/25" : "border-border bg-background hover:border-primary/60"))}>
          {!long(title) && <CalendarDays aria-hidden className={cn("h-4 w-4 shrink-0", look === "bar" && "max-md:hidden", look !== "tile" && "text-primary")} />}
          {/* On a phone the days stand under the name, so neither is cut. */}
          <span className={cn("flex min-w-0 items-center gap-2", look === "bar" && "max-md:flex-col max-md:items-start max-md:gap-0 max-md:text-[13px] max-md:leading-tight")}>
            <span className={cn("max-w-full truncate font-semibold", long(title) && "text-sm")}>{title}</span>
            {look === "bar" && days && days !== title && <span className="max-w-full truncate text-xs max-md:text-[11px] max-md:leading-tight text-muted-foreground"><bdi>{days}</bdi></span>}
          </span>
          <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 opacity-70 transition-transform", look !== "bar" && "ms-auto", open && "rotate-180")} />
        </PopoverTrigger>
        <PopoverContent align={look === "bar" ? "end" : "start"} sideOffset={8} className="sheet flex w-auto max-md:flex-col rounded-2xl p-0">
          <div className="flex w-44 max-md:w-full flex-col gap-3 max-md:gap-1.5 border-e max-md:border-e-0 max-md:border-b border-border p-3 max-md:p-2">
            {extra && <div className="flex flex-col max-md:flex-row max-md:flex-wrap gap-0.5"><p className="max-md:basis-full px-3 pb-0.5 text-[11px] font-semibold text-muted-foreground">{extra.title}</p>{extra.items.map(x => item(x.name, x.name === title, x.range))}</div>}
            {GROUPS.map(g => ({ ...g, keys: g.keys.filter(k => !without.includes(k)) })).filter(g => g.keys.length).map(g => (
              <div key={g.title} className="flex flex-col max-md:flex-row max-md:flex-wrap gap-0.5">
                <p className="max-md:basis-full px-3 pb-0.5 text-[11px] font-semibold text-muted-foreground">{say(g.title)}</p>
                {g.keys.map(k => item(dateKeyName(k), !name && value.preset === k, datesOf(k)))}
              </div>
            ))}
          </div>
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border p-3">
              <p className="text-xs font-semibold text-muted-foreground">{say("Your own dates")}</p>
              <DateInputs from={a} to={b} onChange={(from, to) => { setFirst(null); onChange(named(from, to)); }} />
            </div>
            {/* Until it is here, its place is kept. */}
            <Meanwhile show={<div aria-busy="true" className="h-[20.7rem] w-[30.5rem] max-md:mx-auto max-md:h-[25.95rem] max-md:w-[20.75rem]" />}>
              <Calendar mode="range" dir={dir} numberOfMonths={window.innerWidth < 768 ? 1 : 2} showOutsideDays={false} fixedWeeks className="bg-transparent max-md:mx-auto max-md:[--cell-size:2.75rem]" defaultMonth={noon(value.to)} endMonth={noon(today)} startMonth={new Date(2009, 0)} captionLayout="dropdown"
                reverseMonths={false} selected={{ from: noon(a < "2009-01-01" ? "2009-01-01" : a), to: noon(b) }} onSelect={() => { /* clicks are handled one by one */ }}
                onDayClick={(d, m) => { if (!m.disabled) click(d); }} onDayMouseEnter={d => { if (first) setOver(localDay(d)); }} disabled={{ after: noon(today) }} />
            </Meanwhile>
            <p className="mt-auto border-t border-border px-3 py-2 text-xs text-muted-foreground" aria-live="polite">
              {first ? say("Now click the last day.") : say("Click the first day, then the last.")}{look === "bar" && sameDates() && !first && <> {say("The other pages follow these dates.")}</>}
            </p>
          </div>
        </PopoverContent>
      </Popover>
      {arrows && arrow(1)}
    </div>
  );
}
