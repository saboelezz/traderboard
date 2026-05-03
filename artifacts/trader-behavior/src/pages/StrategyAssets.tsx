import { Target } from "lucide-react";
import { useI18n } from "@/lib/i18n";

function PlaceholderCard({ icon: Icon, title, desc }: { icon: React.ElementType; title: string; desc: string }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-20 px-4 gap-5 max-w-sm mx-auto">
      <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
        <Icon className="h-8 w-8" />
      </div>
      <div className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
      </div>
    </div>
  );
}

export default function StrategyAssets() {
  const { t } = useI18n();
  return (
    <div className="pb-10">
      <div className="mb-6">
        <h1 className="text-lg font-bold text-foreground">{t("nav.strategyAssets")}</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Performance by asset, setup, exchange, and time of day.</p>
      </div>
      <PlaceholderCard
        icon={Target}
        title="Strategy & Asset Breakdown"
        desc="Import and categorize your trades to see performance broken down by asset, trading strategy, exchange, and session. Tag trades to unlock this analysis."
      />
    </div>
  );
}
