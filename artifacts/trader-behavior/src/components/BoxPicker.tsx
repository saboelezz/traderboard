import { KINDS, SHOWS, nameOf, type Box, type Kind } from "@/lib/calendar-days";
import { say } from "@/lib/say";

const GROUPS: Record<Kind, string> = { pnl: "Trading", cash: "Money in and out" };
/** The number in each box of the calendar: chosen above the calendar and in Settings. */
export const BoxPicker = ({ value, onChange }: { value: Box; onChange: (b: Box) => void }) => (
  <select value={value} onChange={e => onChange(e.target.value as Box)} aria-label={say("Show in each box")} className="h-9 min-w-0 max-w-full border text-sm font-medium">
    {KINDS.map(k => <optgroup key={k} label={say(GROUPS[k])}>{SHOWS[k].map(s => <option key={s} value={`${k}:${s}`}>{say(nameOf(k, s))}</option>)}</optgroup>)}
  </select>
);
