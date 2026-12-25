import { useEffect, useState } from "react";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** While a year is being typed the box holds dates such as 0002-05-01, which are not meant yet. */
const real = (d: string) => /^20\d\d-\d\d-\d\d$/.test(d);

/** First and last day of a period, typed or picked. Passes them on only once both make sense. */
export default function DateInputs({ from, to, onChange, className, inputClass }: {
  from: string; to: string; onChange: (from: string, to: string) => void; className?: string; inputClass?: string;
}) {
  const [draft, setDraft] = useState({ from, to });
  useEffect(() => setDraft({ from, to }), [from, to]);
  const set = (next: { from: string; to: string }) => {
    setDraft(next);
    if (real(next.from) && real(next.to) && next.from <= next.to && next.from <= localDay() && (next.from !== from || next.to !== to)) onChange(next.from, next.to);
  };
  const wrong = real(draft.from) && real(draft.to) && draft.from > draft.to;
  const box = cn("min-w-0 rounded-md border bg-background px-2 py-1 text-sm", inputClass, wrong && "border-red-500");
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      <input type="date" aria-label={say("First day")} title={say("First day")} aria-invalid={wrong} value={draft.from} max={localDay()} onChange={e => set({ ...draft, from: e.target.value })} className={box} />
      <input type="date" aria-label={say("Last day")} title={say("Last day")} aria-invalid={wrong} value={draft.to} onChange={e => set({ ...draft, to: e.target.value })} className={box} />
      {wrong && <span role="alert" className="text-xs">{say("The first day must come before the last.")}</span>}
    </div>
  );
}
