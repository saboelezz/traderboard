import { useLocation } from "wouter";
import { Wallet } from "lucide-react";
import { AssetsView } from "@/components/Assets";
import DateChooser from "@/components/DateChooser";
import { PageHead } from "@/components/Panel";
import { useI18n } from "@/lib/i18n";
import { say } from "@/lib/say";
import { useDates } from "@/lib/use-dates";

/** What do I own, and why did it change? (components/Assets.tsx) */
export default function Assets() {
  const { t } = useI18n(), [, go] = useLocation(), [dates, setDates] = useDates();
  return (
    <div className="space-y-3 pb-10">
      <PageHead icon={Wallet} title={t("nav.assets")} question={say("What you own, day by day, and every reason it changed.")}><DateChooser value={dates} onChange={setDates} /></PageHead>
      <AssetsView from={dates.from} to={dates.to} onDates={setDates} onStrategies={() => go("/strategies")} />
    </div>
  );
}
