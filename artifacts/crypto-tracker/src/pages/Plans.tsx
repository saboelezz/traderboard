import React from "react";
import { useSettings } from "@/lib/settings-context";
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
      { label: "Account connections", lite: true, pro: true, enterprise: true, note: "Lite: 2 exchanges" },
      { label: "Manual CSV import", lite: true, pro: true, enterprise: true },
      { label: "Binance, Bybit, OKX REST", lite: true, pro: true, enterprise: true },
      { label: "Real-time polling (30s)", lite: true, pro: "soon", enterprise: "soon" },
      { label: "WebSocket streaming (1s)", lite: false, pro: "soon", enterprise: "soon" },
      { label: "Order book depth (L2)", lite: false, pro: "soon", enterprise: "soon" },
      { label: "Tick-level data", lite: false, pro: false, enterprise: "soon" },
    ],
  },
  {
    category: "Portfolio & PnL",
    items: [
      { label: "Realized PnL tracking", lite: true, pro: true, enterprise: true },
      { label: "Unified multi-exchange ledger", lite: true, pro: true, enterprise: true },
      { label: "7-day / 30-day PnL history", lite: true, pro: true, enterprise: true },
      { label: "Equity curve", lite: true, pro: true, enterprise: true },
      { label: "Reconciliation tools", lite: "partial", pro: true, enterprise: true },
    ],
  },
  {
    category: "Risk Management",
    items: [
      { label: "Drawdown & Sharpe metrics", lite: true, pro: true, enterprise: true },
      { label: "VaR 95% (historical sim)", lite: true, pro: true, enterprise: true },
      { label: "Concentration risk", lite: true, pro: true, enterprise: true },
      { label: "Funding cost monitoring", lite: true, pro: true, enterprise: true },
      { label: "Liquidation heatmaps", lite: false, pro: "soon", enterprise: "soon" },
      { label: "Live margin usage", lite: false, pro: "soon", enterprise: "soon" },
    ],
  },
  {
    category: "Analytics & AI",
    items: [
      { label: "Win rate & R/R insights", lite: true, pro: true, enterprise: true },
      { label: "Fee drag alerts", lite: true, pro: true, enterprise: true },
      { label: "Behavioral insights (AI)", lite: "partial", pro: true, enterprise: true },
      { label: "Carry trade signals", lite: false, pro: true, enterprise: true },
      { label: "Position sizing AI", lite: false, pro: true, enterprise: true },
      { label: "Footprint charts", lite: false, pro: "soon", enterprise: "soon" },
      { label: "GPT trade summaries", lite: false, pro: "soon", enterprise: "soon" },
    ],
  },
  {
    category: "Backtesting",
    items: [
      { label: "SMA / RSI strategies", lite: false, pro: true, enterprise: true },
      { label: "Equity curve & drawdown", lite: false, pro: true, enterprise: true },
      { label: "Sharpe, MAE, trade log", lite: false, pro: true, enterprise: true },
      { label: "Tick-level backtesting", lite: false, pro: false, enterprise: "soon" },
    ],
  },
  {
    category: "Platform",
    items: [
      { label: "Light / Dark / High-Contrast", lite: true, pro: true, enterprise: true },
      { label: "English, Spanish, Arabic (RTL)", lite: true, pro: true, enterprise: true },
      { label: "Privacy mode", lite: true, pro: true, enterprise: true },
      { label: "Responsive web app", lite: true, pro: true, enterprise: true },
      { label: "Native mobile app", lite: false, pro: "soon", enterprise: "soon" },
      { label: "API key encryption (local)", lite: true, pro: true, enterprise: true },
    ],
  },
];

const TIERS = [
  { id: "lite",       label: "Lite",            icon: Zap,       price: "Free",     period: "forever",  color: "text-muted-foreground", border: "border-border",      bg: "",              badge: "bg-muted text-muted-foreground",   highlight: false },
  { id: "pro",        label: "Pro",             icon: Star,      price: "$29",      period: "/month",   color: "text-primary",          border: "border-primary/50",  bg: "bg-primary/5",  badge: "bg-primary/15 text-primary",       highlight: true  },
  { id: "enterprise", label: "Enterprise",      icon: Building2, price: "Contact",  period: "",         color: "text-muted-foreground", border: "border-border",      bg: "",              badge: "bg-muted text-muted-foreground",   highlight: false },
];

function Chip({ val }: { val: boolean | "partial" | "soon" }) {
  if (val === true)      return <CheckCircle className="w-4 h-4 text-emerald-400 mx-auto" />;
  if (val === false)     return <XCircle     className="w-4 h-4 text-muted-foreground/35 mx-auto" />;
  if (val === "soon")    return <Clock       className="w-4 h-4 text-amber-400 mx-auto" />;
  return <div className="w-3.5 h-3.5 rounded-full border-2 border-amber-400/60 mx-auto" />;
}

export default function Plans() {
  const { t } = useSettings();

  const tierDescs: Record<string, string> = {
    lite: t.plans.liteDesc,
    pro: t.plans.proDesc,
    enterprise: t.plans.enterpriseDesc,
  };

  return (
    <div className="space-y-6 md:space-y-8">
      <div>
        <h1 className="text-xl md:text-2xl font-bold">{t.plans.title}</h1>
        <p className="text-muted-foreground text-sm mt-1">{t.plans.subtitle}</p>
      </div>

      {/* Tier cards — stack on mobile */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {TIERS.map((tier) => {
          const Icon = tier.icon;
          return (
            <div key={tier.id} className={cn("border rounded-2xl p-5 relative", tier.border, tier.bg, tier.highlight && "shadow-lg shadow-primary/10")}>
              {tier.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="bg-primary text-primary-foreground text-xs font-bold px-3 py-1 rounded-full">{t.plans.mostPopular}</span>
                </div>
              )}
              <div className="flex items-center gap-2 mb-2">
                <Icon className={cn("w-5 h-5", tier.color)} />
                <span className={cn("font-bold text-base", tier.color)}>{tier.label}</span>
              </div>
              <div className="mb-2">
                <span className={cn("text-2xl font-black", tier.color)}>{tier.price}</span>
                <span className="text-muted-foreground text-sm">{tier.id === "lite" ? ` ${t.plans.foreverFree}` : tier.period}</span>
              </div>
              <p className="text-xs text-muted-foreground">{tierDescs[tier.id]}</p>
              {tier.id === "enterprise" && (
                <div className="mt-2 flex items-center gap-1 text-xs text-amber-400">
                  <Clock className="w-3 h-3" /><span>{t.plans.infraRequired}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><CheckCircle className="w-3.5 h-3.5 text-emerald-400" />{t.plans.available}</span>
        <span className="flex items-center gap-1"><XCircle className="w-3.5 h-3.5 text-muted-foreground/40" />{t.plans.notIncluded}</span>
        <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-amber-400" />{t.plans.comingSoon}</span>
        <span className="flex items-center gap-1"><div className="w-3.5 h-3.5 rounded-full border-2 border-amber-400/60" />{t.plans.partial}</span>
      </div>

      {/* Feature table — hidden on xs, shown on sm+ */}
      <div className="bg-card border border-card-border rounded-2xl overflow-hidden hidden sm:block">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-start px-5 py-3 text-sm font-semibold w-1/2">Feature</th>
                {TIERS.map((tier) => {
                  const Icon = tier.icon;
                  return (
                    <th key={tier.id} className="px-3 py-3 text-center w-[16%]">
                      <div className="flex flex-col items-center gap-1">
                        <Icon className={cn("w-3.5 h-3.5", tier.color)} />
                        <span className={cn("text-xs font-bold", tier.color)}>{tier.label}</span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {FEATURES.map((section) => (
                <React.Fragment key={section.category}>
                  <tr className="bg-muted/20">
                    <td colSpan={4} className="px-5 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{section.category}</td>
                  </tr>
                  {section.items.map((f) => (
                    <tr key={f.label} className="border-b border-border/40 hover:bg-accent/20">
                      <td className="px-5 py-2.5">
                        <div className="text-sm">{f.label}</div>
                        {f.note && <div className="text-xs text-muted-foreground">{f.note}</div>}
                      </td>
                      <td className="px-3 py-2.5 text-center"><Chip val={f.lite} /></td>
                      <td className="px-3 py-2.5 text-center"><Chip val={f.pro} /></td>
                      <td className="px-3 py-2.5 text-center"><Chip val={f.enterprise} /></td>
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile feature list — shown only on xs */}
      <div className="sm:hidden space-y-4">
        {FEATURES.map((section) => (
          <div key={section.category} className="bg-card border border-card-border rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-muted/30 border-b border-border">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{section.category}</span>
            </div>
            <div className="divide-y divide-border/40">
              {section.items.map((f) => (
                <div key={f.label} className="px-4 py-3">
                  <div className="text-sm font-medium mb-2">{f.label}</div>
                  <div className="flex items-center gap-4">
                    {TIERS.map((tier) => (
                      <div key={tier.id} className="flex flex-col items-center gap-1 min-w-0 flex-1">
                        <Chip val={f[tier.id as "lite" | "pro" | "enterprise"]} />
                        <span className={cn("text-[10px] font-semibold", tier.color)}>{tier.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Disclaimers */}
      <div className="space-y-2">
        <div className="flex items-start gap-2 p-3 rounded-xl border border-amber-400/20 bg-amber-400/5 text-xs text-muted-foreground">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
          <span>{t.plans.aiDisclaimer}</span>
        </div>
        <div className="flex items-start gap-2 p-3 rounded-xl border border-border text-xs text-muted-foreground">
          <CheckCircle className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
          <span>{t.plans.privacyNote}</span>
        </div>
      </div>
    </div>
  );
}
