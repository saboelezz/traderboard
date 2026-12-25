import { useLocation, useSearch } from "wouter";
import { Target } from "lucide-react";
import DateChooser from "@/components/DateChooser";
import { PageHead } from "@/components/Panel";
import { StrategiesView } from "@/components/Strategies";
import type { DateRange } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { say } from "@/lib/say";
import { useDates } from "@/lib/use-dates";

/**
 * Which of my trades make or lose money? (components/Strategies.tsx) Everything lives in the address
 * (?from=&to=&by=&sort=&market=&side=&ex=&min=&sel=), so a view can be bookmarked and the back button works.
 */
export default function Strategies() {
  const { t } = useI18n(), [, go] = useLocation(), q = new URLSearchParams(useSearch()), [dates, setDates] = useDates();
  const set = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(q);
    for (const [k, v] of Object.entries(changes)) (v == null ? next.delete(k) : next.set(k, v));
    go(`/strategies?${next.toString()}`, { replace: true });
  };
  const choose = (r: DateRange) => { setDates(r); set({ from: r.from, to: r.to, sel: null }); };
  return (
    <div className="space-y-3 pb-10">
      <PageHead icon={Target} title={t("nav.strategies")} question={say("Which coins, strategies, markets and times make or lose you money.")}><DateChooser value={dates} onChange={choose} /></PageHead>
      <StrategiesView from={dates.from} to={dates.to} q={q} set={set} onDates={choose} />
    </div>
  );
}
