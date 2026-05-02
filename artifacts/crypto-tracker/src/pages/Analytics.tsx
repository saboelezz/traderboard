import { useState } from "react";
import { useGetPortfolioPnl, useGetPortfolioSummary, getGetPortfolioPnlQueryKey } from "@workspace/api-client-react";
import { useSettings } from "@/lib/settings-context";
import { formatCurrency, formatShortDate, pnlColor, pnlBg } from "@/lib/format";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  LineChart, Line, ReferenceLine, PieChart, Pie, Legend,
} from "recharts";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const COLORS = ["hsl(175 60% 35%)", "hsl(38 92% 50%)", "hsl(340 75% 55%)", "hsl(280 65% 60%)", "hsl(220 70% 50%)"];

export default function Analytics() {
  const { t } = useSettings();
  const [days, setDays] = useState<7 | 30>(30);
  const [exchange, setExchange] = useState<string | undefined>();
  const [instrumentType, setInstrumentType] = useState<string | undefined>();

  const params = { days, exchange, instrumentType: instrumentType as "spot" | "futures" | "options" | undefined };
  const { data: pnlData, isLoading } = useGetPortfolioPnl(params, {
    query: { queryKey: getGetPortfolioPnlQueryKey(params) },
  });
  const { data: summary } = useGetPortfolioSummary();

  const chartData = pnlData?.days?.map((d) => ({
    date: formatShortDate(d.date),
    netPnl: d.netPnl,
    fees: d.fees,
    fundingCosts: d.fundingCosts,
    tradeCount: d.tradeCount,
  })) ?? [];

  const cumulative = chartData.reduce<{ date: string; cumPnl: number }[]>((acc, d) => {
    const prev = acc[acc.length - 1]?.cumPnl ?? 0;
    acc.push({ date: d.date, cumPnl: prev + d.netPnl });
    return acc;
  }, []);

  const statCards = [
    { label: "Total PnL", value: formatCurrency(pnlData?.totalRealizedPnl), color: pnlColor(pnlData?.totalRealizedPnl) },
    { label: "Total Fees", value: formatCurrency(-(pnlData?.totalFees ?? 0)), color: "text-red-400" },
    { label: "Funding Costs", value: formatCurrency(-(pnlData?.totalFundingCosts ?? 0)), color: "text-red-400" },
    { label: "Win Rate", value: `${(summary?.winRate ?? 0).toFixed(1)}%`, color: (summary?.winRate ?? 0) >= 50 ? "text-emerald-400" : "text-red-400" },
    { label: "Avg Win", value: formatCurrency(summary?.avgWin), color: "text-emerald-400" },
    { label: "Avg Loss", value: formatCurrency(summary?.avgLoss ? -summary.avgLoss : 0), color: "text-red-400" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t.analytics.title}</h1>
        <div className="flex gap-2">
          <Select onValueChange={(v) => setDays(v === "7" ? 7 : 30)} defaultValue="30">
            <SelectTrigger className="w-28 h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">7 Days</SelectItem>
              <SelectItem value="30">30 Days</SelectItem>
            </SelectContent>
          </Select>
          <Select onValueChange={(v) => setExchange(v === "all" ? undefined : v)} defaultValue="all">
            <SelectTrigger className="w-28 h-8 text-xs">
              <SelectValue placeholder="Exchange" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Exchanges</SelectItem>
              <SelectItem value="binance">Binance</SelectItem>
              <SelectItem value="bybit">Bybit</SelectItem>
              <SelectItem value="okx">OKX</SelectItem>
              <SelectItem value="manual">Manual</SelectItem>
            </SelectContent>
          </Select>
          <Select onValueChange={(v) => setInstrumentType(v === "all" ? undefined : v)} defaultValue="all">
            <SelectTrigger className="w-28 h-8 text-xs">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="spot">Spot</SelectItem>
              <SelectItem value="futures">Futures</SelectItem>
              <SelectItem value="options">Options</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {statCards.map((s) => (
          <div key={s.label} className="bg-card border border-card-border rounded-xl p-3">
            <div className="text-xs text-muted-foreground mb-1">{s.label}</div>
            <div className={cn("text-base font-bold font-mono tabular-nums", s.color)}>{s.value}</div>
          </div>
        ))}
      </div>

      {isLoading ? (
        <div className="text-center text-muted-foreground py-16">{t.common.loading}</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Daily PnL Bar */}
          <div className="bg-card border border-card-border rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-4">Daily Net PnL</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData} barSize={12}>
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "11px" }} formatter={(v: number) => [formatCurrency(v), "Net PnL"]} />
                <ReferenceLine y={0} stroke="hsl(var(--border))" />
                <Bar dataKey="netPnl" radius={[3, 3, 0, 0]}>
                  {chartData.map((e, i) => <Cell key={i} fill={e.netPnl >= 0 ? "hsl(152 76% 40%)" : "hsl(0 84% 60%)"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Cumulative PnL Line */}
          <div className="bg-card border border-card-border rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-4">Cumulative PnL</h3>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={cumulative}>
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "11px" }} formatter={(v: number) => [formatCurrency(v), "Cumulative PnL"]} />
                <ReferenceLine y={0} stroke="hsl(var(--border))" />
                <Line type="monotone" dataKey="cumPnl" stroke="hsl(38 92% 50%)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Fees breakdown */}
          <div className="bg-card border border-card-border rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-4">{t.analytics.feesBreakdown}</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData} barSize={10}>
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "11px" }} />
                <Bar dataKey="fees" fill="hsl(0 84% 60%)" radius={[3, 3, 0, 0]} name="Trading Fees" />
                <Bar dataKey="fundingCosts" fill="hsl(38 92% 50%)" radius={[3, 3, 0, 0]} name="Funding" />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Trade count */}
          <div className="bg-card border border-card-border rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-4">Trade Activity</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData} barSize={12}>
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "11px" }} />
                <Bar dataKey="tradeCount" fill="hsl(175 60% 35%)" radius={[3, 3, 0, 0]} name="Trades" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
