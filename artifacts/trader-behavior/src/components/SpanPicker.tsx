import { useEffect, useRef } from "react";
import DateChooser from "@/components/DateChooser";
import { datesOf, localDay, type DateRange } from "@/lib/dates";
import { COUNTS, STEPS, countName, lastSteps, type SpanInfo, type Step, type useSpan } from "@/lib/span";
import { say } from "@/lib/say";

const NAMES: Record<Step, string> = { week: "Week", month: "Month", quarter: "Quarter", year: "Year" };

/** Weeks, months, quarters or years, and the dates: the last few whole ones, or any others. */
export default function SpanPicker({ value: { span, choose, setStep }, info }: { value: ReturnType<typeof useSpan>; info?: SpanInfo }) {
  // The step really shown: a span too long for weeks comes back in months.
  const by = info?.by ?? span.by;
  // Only one's own dates limit the steps; a ready-made span changes with the step.
  const own = span.count === "custom" || span.count === "all";
  const tooMany = (s: Step) => own && !!info && !info.steps.includes(s);
  const usual = own ? null : lastSteps(span.by, Number(span.count));
  const from = span.count === "custom" ? span.from : info?.from ?? usual?.from, to = span.count === "custom" ? span.to : info?.to;
  const few = COUNTS[by].map(n => ({ name: countName(by, n), range: lastSteps(by, n) }));
  const dates: DateRange = span.count === "all" ? { ...datesOf("all"), from: from ?? datesOf("all").from } : { from: from ?? localDay(), to: to ?? localDay(), preset: span.preset ?? "custom" };
  const name = own ? (dates.preset === "custom" ? few.find(x => x.range.from === from && x.range.to === to)?.name : undefined) : countName(by, Number(span.count));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="seg" role="group" aria-label={say("Show by")}>
        {STEPS.map(s => (
          <button key={s} type="button" onClick={() => setStep(s)} aria-pressed={by === s} disabled={tooMany(s)}
            title={tooMany(s) ? say("Too many columns for these dates. Choose a shorter time.") : undefined}
            className="px-3 py-1 text-sm whitespace-nowrap text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed">
            {say(NAMES[s])}
          </button>
        ))}
      </div>
      <DateChooser value={dates} name={name} onChange={choose} extra={{ title: say("Whole columns"), items: few }} />
    </div>
  );
}

/** A wide table opens at its newest column, the last one. */
export function useNewestInView(what: unknown) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollLeft = getComputedStyle(el).direction === "rtl" ? -el.scrollWidth : el.scrollWidth;
  }, [what]);
  return box;
}
