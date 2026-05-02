import { useGetPortfolioSummary, useGetPortfolioPnl, useGetExchangePrices, useGetInsights, getGetExchangePricesQueryKey } from "@workspace/api-client-react";
import { useSettings } from "@/lib/settings-context";
import { formatCurrency, formatPct, pnlColor, formatShortDate, pnlBg } from "@/lib/format";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, ReferenceLine } from "recharts";
import { useState, useEffect } from "react";
import { TrendingUp, TrendingDown, Wallet, Activity, Trophy, DollarSign, BarChart2, Target, AlertTriangle, Info, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

function StatCard({ label, value, sub, icon: Icon, valueClass }: { label: string; value: string; sub?: string; icon: React.ElementType; valueClass?: string }) {
  const { privacyMode } = useSettings();
  return (
    <div className="bg-card border border-card-border rounded-xl p-4 flex flex-col gap-2 hover:border-primary/30 transition-colors" data-testid={`stat-${label.toLowerCase().replace(/\s+/g, "-")}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground font-medium uppercase tracking-wide">{label}</span>
        <Icon className="w-4 h-4 text-muted-foreground" />
      </div>
      <div className={cn("text-2xl font-bold tabular-nums", valueClass, privacyMode && "blur-privacy")}>
        {value}
      </div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

function PriceTicker() {
  const { t } = useSettings();
  const [symbols] = useState("BTC,ETH,SOL,BNB,XRP");
  const { data } = useGetExchangePrices(
    { symbols },
    { query: { queryKey: getGetExchangePricesQueryKey({ symbols }), refetchInterval: 30000 } }
  );

  return (
    <div className="bg-card border border-card-border rounded-xl p-4">
      <h3 className="text-sm font-semibold mb-3 text-foreground">{t.dashboard.priceTickerTitle}</h3>
      <div className="space-y-2">
        {data?.prices?.map((p) => (
          <div key={p.symbol} className="flex items-center justify-between py-1.5 border-b border-border/50 last:border-0" data-testid={`price-${p.symbol}`}>
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-sm">{p.symbol}</span>
              <span className="text-xs text-muted-foreground">{p.exchange}</span>
            </div>
            <div className="text-right">
              <div className="font-mono font-semibold text-sm">{formatCurrency(p.price)}</div>
              <div className={cn("text-xs font-mono", pnlColor(p.change24h))}>
                {formatPct(p.change24hPct)}
              </div>
            </div>
          </div>
        ))}
        {!data?.prices?.length && (
          <div className="text-sm text-muted-foreground text-center py-4">{t.common.loading}</div>
        )}
      </div>
    </div>
  );
}

const insightIcons = {
  trend: BarChart2,
  behavior: Target,
  risk: AlertTriangle,
  opportunity: Zap,
};

const severityStyles = {
  info: "border-blue-400/30 bg-blue-400/5",
  warning: "border-amber-400/30 bg-amber-400/5",
  positive: "border-emerald-400/30 bg-emerald-400/5",
};

const severityIconColors = {
  info: "text-blue-400",
  warning: "text-amber-400",
  positive: "text-emerald-400",
};

export default function Dashboard() {
  const { t, privacyMode } = useSettings();
  const [days, setDays] = useState<7 | 30>(7);
  const { data: summary, isLoading: summaryLoading } = useGetPortfolioSummary();
  const { data: pnlData, isLoading: pnlLoading } = useGetPortfolioPnl({ days });
  const { data: insightsData } = useGetInsights();

  const chartData = pnlData?.days?.map((d) => ({
    date: formatShortDate(d.date),
    netPnl: d.netPnl,
    fees: d.fees,
  })) ?? [];

  const isPositive = (summary?.realizedPnlToday ?? 0) >= 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t.dashboard.title}</h1>
        <p className="text-muted-foreground text-sm mt-1">
          {new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label={t.dashboard.totalBalance}
          value={summaryLoading ? t.common.loading : formatCurrency(summary?.totalBalance)}
          icon={Wallet}
        />
        <StatCard
          label={t.dashboard.todayPnl}
          value={summaryLoading ? t.common.loading : formatCurrency(summary?.realizedPnlToday)}
          icon={isPositive ? TrendingUp : TrendingDown}
          valueClass={pnlColor(summary?.realizedPnlToday)}
        />
        <StatCard
          label={t.dashboard.weekPnl}
          value={summaryLoading ? t.common.loading : formatCurrency(summary?.realizedPnlWeek)}
          icon={BarChart2}
          valueClass={pnlColor(summary?.realizedPnlWeek)}
        />
        <StatCard
          label={t.dashboard.monthPnl}
          value={summaryLoading ? t.common.loading : formatCurrency(summary?.realizedPnlMonth)}
          icon={Activity}
          valueClass={pnlColor(summary?.realizedPnlMonth)}
        />
        <StatCard
          label={t.dashboard.unrealizedPnl}
          value={summaryLoading ? t.common.loading : formatCurrency(summary?.unrealizedPnl)}
          icon={DollarSign}
          valueClass={pnlColor(summary?.unrealizedPnl)}
        />
        <StatCard
          label={t.dashboard.winRate}
          value={summaryLoading ? t.common.loading : `${(summary?.winRate ?? 0).toFixed(1)}%`}
          sub={`${t.dashboard.avgWin}: ${formatCurrency(summary?.avgWin)}`}
          icon={Trophy}
          valueClass={(summary?.winRate ?? 0) >= 50 ? "text-emerald-400" : "text-red-400"}
        />
        <StatCard
          label={t.dashboard.openPositions}
          value={summaryLoading ? t.common.loading : String(summary?.openPositionsCount ?? 0)}
          sub={`${t.dashboard.totalTrades}: ${summary?.totalTradesCount ?? 0}`}
          icon={Layers}
        />
        <StatCard
          label={t.dashboard.avgLoss}
          value={summaryLoading ? t.common.loading : formatCurrency(summary?.avgLoss)}
          icon={TrendingDown}
          valueClass="text-red-400"
        />
      </div>

      {/* PnL Chart + Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* PnL Chart */}
        <div className="lg:col-span-2 bg-card border border-card-border rounded-xl p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold">{t.dashboard.pnlChart}</h3>
            <div className="flex gap-1">
              {([7, 30] as const).map((d) => (
                <button
                  key={d}
                  data-testid={`pnl-days-${d}`}
                  onClick={() => setDays(d)}
                  className={cn(
                    "px-3 py-1 rounded-md text-xs font-medium transition-colors",
                    days === d ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-accent"
                  )}
                >
                  {d === 7 ? t.dashboard.days7 : t.dashboard.days30}
                </button>
              ))}
            </div>
          </div>
          {pnlLoading ? (
            <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">{t.common.loading}</div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData} barSize={16}>
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }}
                  formatter={(v: number) => [formatCurrency(v), "Net PnL"]}
                />
                <ReferenceLine y={0} stroke="hsl(var(--border))" />
                <Bar dataKey="netPnl" radius={[4, 4, 0, 0]}>
                  {chartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.netPnl >= 0 ? "hsl(152 76% 40%)" : "hsl(0 84% 60%)"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
          {pnlData && (
            <div className="flex gap-4 mt-3 pt-3 border-t border-border">
              <div>
                <div className="text-xs text-muted-foreground">Total PnL</div>
                <div className={cn("text-sm font-semibold tabular-nums", pnlColor(pnlData.totalRealizedPnl), privacyMode && "blur-privacy")}>
                  {formatCurrency(pnlData.totalRealizedPnl)}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Fees</div>
                <div className="text-sm font-semibold text-red-400 tabular-nums">{formatCurrency(-pnlData.totalFees)}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Funding</div>
                <div className="text-sm font-semibold text-red-400 tabular-nums">{formatCurrency(-pnlData.totalFundingCosts)}</div>
              </div>
            </div>
          )}
        </div>

        {/* Price ticker */}
        <PriceTicker />
      </div>

      {/* Insights preview */}
      {insightsData && insightsData.insights.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold mb-3">{t.dashboard.insightsTitle}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {insightsData.insights.slice(0, 4).map((insight) => {
              const Icon = insightIcons[insight.type as keyof typeof insightIcons] ?? Info;
              const style = severityStyles[insight.severity as keyof typeof severityStyles] ?? severityStyles.info;
              const iconColor = severityIconColors[insight.severity as keyof typeof severityIconColors] ?? "text-blue-400";
              return (
                <div key={insight.id} className={cn("border rounded-xl p-4", style)} data-testid={`insight-${insight.id}`}>
                  <div className="flex items-start gap-3">
                    <Icon className={cn("w-4 h-4 mt-0.5 flex-shrink-0", iconColor)} />
                    <div>
                      <div className="text-sm font-semibold">{insight.title}</div>
                      <div className="text-xs text-muted-foreground mt-1 leading-relaxed">{insight.description}</div>
                      {insight.metricValue && (
                        <div className="mt-2">
                          <span className={cn("text-xs font-bold px-2 py-0.5 rounded-full", pnlBg(0))}>{insight.metricValue}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function Layers(props: React.SVGProps<SVGSVGElement> & { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/>
      <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/>
      <path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>
    </svg>
  );
}
