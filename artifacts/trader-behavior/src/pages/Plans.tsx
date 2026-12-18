import { cn } from "@/lib/utils";
import { CheckCircle, XCircle, Clock, Zap, Star, Building2, AlertTriangle } from "lucide-react";

interface Feature {
  label: string;
  lite: boolean | "partial" | "soon";
  pro: boolean | "partial" | "soon";
  enterprise: boolean | "partial" | "soon";
  note?: string;
}

const FEATURES: { category: string; items: Feature[] }[] = [
  {
    category: "Data & Connections",
    items: [
      { label: "CSV import", lite: true, pro: true, enterprise: true },
      { label: "Binance and Bybit import by API key", lite: "partial", pro: "partial", enterprise: "partial", note: "Brings in individual orders, without close times or final results" },
      { label: "OKX import by API key", lite: "soon", pro: "soon", enterprise: "soon" },
      { label: "Live prices for open positions", lite: "soon", pro: "soon", enterprise: "soon" },
      { label: "Tick-level historical data", lite: false, pro: false, enterprise: "soon" },
    ],
  },
  {
    category: "Portfolio & PnL",
    items: [
      { label: "Realized P&L, before and after fees", lite: true, pro: true, enterprise: true },
      { label: "Daily P&L calendar and heatmaps", lite: true, pro: true, enterprise: true },
      { label: "Equity curve", lite: true, pro: true, enterprise: true },
      { label: "Fee breakdown by exchange", lite: true, pro: true, enterprise: true },
      { label: "List of open positions", lite: true, pro: true, enterprise: true },
      { label: "Unrealized P&L on open positions", lite: "soon", pro: "soon", enterprise: "soon" },
      { label: "Funding costs", lite: "soon", pro: "soon", enterprise: "soon" },
    ],
  },
  {
    category: "Risk",
    items: [
      { label: "Maximum drawdown", lite: true, pro: true, enterprise: true },
      { label: "Sharpe and Sortino ratios", lite: true, pro: true, enterprise: true, note: "Calculated per trade, not per year" },
      { label: "Value at risk (95%)", lite: true, pro: true, enterprise: true, note: "Per trade, from your own history" },
      { label: "Concentration by asset", lite: true, pro: true, enterprise: true },
      { label: "Liquidation heatmaps", lite: false, pro: "soon", enterprise: "soon" },
    ],
  },
  {
    category: "Behavior",
    items: [
      { label: "Behavior score and classification", lite: true, pro: true, enterprise: true, note: "Based on published studies. Needs trades with close times" },
      { label: "Holding losers and trading bigger after losses", lite: true, pro: true, enterprise: true, note: "Compared with your own history" },
      { label: "Skill or luck check", lite: true, pro: true, enterprise: true },
      { label: "Win rate, average win and average loss", lite: true, pro: true, enterprise: true },
      { label: "Average P&L by hour and weekday", lite: true, pro: true, enterprise: true },
      { label: "Win and loss streaks", lite: true, pro: true, enterprise: true },
      { label: "Trading journal, mood and trade tags", lite: true, pro: true, enterprise: true },
    ],
  },
  {
    category: "Backtesting",
    items: [
      { label: "Moving average (SMA) crossover", lite: false, pro: true, enterprise: true, note: "Daily prices, up to one year" },
      { label: "RSI mean reversion", lite: false, pro: true, enterprise: true, note: "Daily prices, up to one year" },
      { label: "Equity curve, drawdown, Sharpe ratio and trade list", lite: false, pro: true, enterprise: true },
      { label: "Tick-level backtesting", lite: false, pro: false, enterprise: "soon" },
      { label: "Custom indicators", lite: false, pro: false, enterprise: "soon" },
    ],
  },
  {
    category: "Platform",
    items: [
      { label: "Light and dark themes", lite: true, pro: true, enterprise: true },
      { label: "English, Arabic, Spanish, Chinese and Russian", lite: "partial", pro: "partial", enterprise: "partial", note: "Some text is still in English only" },
      { label: "Export trades to CSV", lite: true, pro: true, enterprise: true },
      { label: "Delete your data from the app", lite: "soon", pro: "soon", enterprise: "soon" },
      { label: "Privacy mode (hide balances)", lite: "soon", pro: "soon", enterprise: "soon" },
      { label: "High-contrast theme", lite: "soon", pro: "soon", enterprise: "soon" },
      { label: "Customizable dashboard widgets", lite: false, pro: "soon", enterprise: "soon" },
      { label: "Mobile app (iOS and Android)", lite: false, pro: "soon", enterprise: "soon" },
    ],
  },
];

const TIERS = [
  {
    id: "lite",
    label: "Lite",
    icon: Zap,
    price: "Free",
    period: "forever",
    color: "text-muted-foreground",
    borderClass: "border-border",
    bgClass: "",
    desc: "Trade tracking, P&L, risk figures, journal and the research-based behavior score.",
    highlight: false,
  },
  {
    id: "pro",
    label: "Pro",
    icon: Star,
    price: "$29",
    period: "/month (planned)",
    color: "text-primary",
    borderClass: "border-primary/50",
    bgClass: "bg-primary/5",
    desc: "Everything in Lite, plus backtesting. Not on sale yet.",
    highlight: true,
  },
  {
    id: "enterprise",
    label: "Enterprise",
    icon: Building2,
    price: "Planned",
    period: "",
    color: "text-muted-foreground",
    borderClass: "border-border",
    bgClass: "",
    desc: "Planned for tick-level data and custom indicators. Not available yet.",
    highlight: false,
  },
];

function FeatureStatus({ val }: { val: boolean | "partial" | "soon" }) {
  if (val === true) return <CheckCircle className="w-4 h-4 text-emerald-400 mx-auto" />;
  if (val === false) return <XCircle className="w-4 h-4 text-muted-foreground/40 mx-auto" />;
  if (val === "soon") return <Clock className="w-4 h-4 text-amber-400 mx-auto" />;
  return <div className="w-4 h-4 rounded-full border-2 border-amber-400/50 mx-auto" />;
}

export default function Plans() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pricing Tiers</h1>
        <p className="text-muted-foreground text-sm mt-1">
          TraderBoard is free for now, and everything marked Available is open to everyone. The table shows how features may be split once paid plans start.
        </p>
      </div>

      {/* Tier cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {TIERS.map((tier) => {
          const Icon = tier.icon;
          return (
            <div
              key={tier.id}
              className={cn("border rounded-2xl p-6 relative", tier.borderClass, tier.bgClass, tier.highlight && "shadow-lg shadow-primary/10")}
            >
              <div className="flex items-center gap-2 mb-3">
                <Icon className={cn("w-5 h-5", tier.color)} />
                <span className={cn("font-bold text-lg", tier.color)}>{tier.label}</span>
              </div>
              <div className="mb-3">
                <span className={cn("text-3xl font-black", tier.color)}>{tier.price}</span>
                <span className="text-muted-foreground text-sm ms-1">{tier.period}</span>
              </div>
              <p className="text-sm text-muted-foreground">{tier.desc}</p>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5"><CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> Available</div>
        <div className="flex items-center gap-1.5"><XCircle className="w-3.5 h-3.5 text-muted-foreground/40" /> Not included</div>
        <div className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-amber-400" /> Planned</div>
        <div className="flex items-center gap-1.5"><div className="w-3.5 h-3.5 rounded-full border-2 border-amber-400/50" /> Partial</div>
      </div>

      {/* Feature table */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-start px-5 py-4 text-sm font-semibold w-1/2">Feature</th>
                {TIERS.map((tier) => {
                  const Icon = tier.icon;
                  return (
                    <th key={tier.id} className="px-4 py-4 text-center w-[16%]">
                      <div className="flex flex-col items-center gap-1">
                        <Icon className={cn("w-4 h-4", tier.color)} />
                        <span className={cn("text-xs font-bold", tier.color)}>{tier.label}</span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {FEATURES.map((section) => (
                <>
                  <tr key={section.category} className="bg-muted/20">
                    <td colSpan={4} className="px-5 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      {section.category}
                    </td>
                  </tr>
                  {section.items.map((feature) => (
                    <tr key={feature.label} className="border-b border-border/50 hover:bg-accent/20 transition-colors">
                      <td className="px-5 py-3">
                        <div className="text-sm">{feature.label}</div>
                        {feature.note && <div className="text-xs text-muted-foreground mt-0.5">{feature.note}</div>}
                      </td>
                      <td className="px-4 py-3 text-center"><FeatureStatus val={feature.lite} /></td>
                      <td className="px-4 py-3 text-center"><FeatureStatus val={feature.pro} /></td>
                      <td className="px-4 py-3 text-center"><FeatureStatus val={feature.enterprise} /></td>
                    </tr>
                  ))}
                </>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Disclaimers */}
      <div className="space-y-2">
        <div className="flex items-start gap-2 p-3 rounded-xl border border-amber-400/20 bg-amber-400/5 text-xs text-muted-foreground">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>
            TraderBoard describes your past trades. It is for <strong className="text-foreground">education only</strong> and is not financial advice.
          </span>
        </div>
        <div className="flex items-start gap-2 p-3 rounded-xl border border-border text-xs text-muted-foreground">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Your trades and journal are stored on TraderBoard&apos;s server. Other users can&apos;t see them. They are not encrypted from us: the people who run TraderBoard can access the database. Exchange API keys are sent to our server for each import and are not saved.
          </span>
        </div>
      </div>
    </div>
  );
}
