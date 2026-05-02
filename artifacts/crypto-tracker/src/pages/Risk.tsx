import { useRisk } from "@/hooks/use-api";
import { useSettings } from "@/lib/settings-context";
import { formatCurrency, pnlColor, pnlBg, formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  ReferenceLine, PieChart, Pie, Cell, Legend,
} from "recharts";
import { AlertTriangle, TrendingDown, TrendingUp, Shield, Activity, Zap, DollarSign, Target } from "lucide-react";

const COLORS = ["hsl(175 60% 35%)", "hsl(38 92% 50%)", "hsl(340 75% 55%)", "hsl(280 65% 60%)", "hsl(220 70% 50%)", "hsl(150 60% 45%)", "hsl(30 90% 55%)", "hsl(200 80% 50%)"];

function RiskGauge({ value, max, label, color }: { value: number; max: number; label: string; color: string }) {
  const pct = Math.min(100, (Math.abs(value) / max) * 100);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className={cn("font-mono font-semibold", color)}>{value.toFixed(1)}%</span>
      </div>
      <div className="h-2 bg-muted rounded-full overflow-hidden">
        <div className={cn("h-full rounded-full transition-all", pct > 66 ? "bg-red-400" : pct > 33 ? "bg-amber-400" : "bg-emerald-400")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function MetricCard({ label, value, sub, icon: Icon, valueClass, testId }: { label: string; value: string; sub?: string; icon: React.ElementType; valueClass?: string; testId?: string }) {
  return (
    <div className="bg-card border border-card-border rounded-xl p-4" data-testid={testId}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-muted-foreground font-medium uppercase tracking-wide">{label}</span>
        <Icon className="w-4 h-4 text-muted-foreground" />
      </div>
      <div className={cn("text-xl font-bold tabular-nums font-mono", valueClass)}>{value}</div>
      {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
    </div>
  );
}

export default function Risk() {
  const { t } = useSettings();
  const { data, isLoading } = useRisk();

  if (isLoading) {
    return <div className="text-center text-muted-foreground py-16">{t.common.loading}</div>;
  }

  if (!data) {
    return <div className="text-center text-muted-foreground py-16">{t.common.noData}</div>;
  }

  const { summary, equityCurve, concentration, exchangeBreakdown, instrumentBreakdown } = data;

  const riskLevel = summary.maxDrawdownPct > 30 ? "High" : summary.maxDrawdownPct > 15 ? "Medium" : "Low";
  const riskColor = riskLevel === "High" ? "text-red-400" : riskLevel === "Medium" ? "text-amber-400" : "text-emerald-400";
  const riskBorder = riskLevel === "High" ? "border-red-400/30" : riskLevel === "Medium" ? "border-amber-400/30" : "border-emerald-400/30";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Risk Management</h1>
          <p className="text-muted-foreground text-sm mt-1">Portfolio risk metrics, drawdown analysis, and concentration risk</p>
        </div>
        <div className={cn("flex items-center gap-2 px-4 py-2 rounded-xl border", riskBorder, "bg-card")}>
          <Shield className={cn("w-4 h-4", riskColor)} />
          <span className={cn("font-semibold text-sm", riskColor)}>Risk Level: {riskLevel}</span>
        </div>
      </div>

      {/* Key metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard label="Max Drawdown" value={`${summary.maxDrawdownPct.toFixed(1)}%`} icon={TrendingDown} valueClass={summary.maxDrawdownPct > 20 ? "text-red-400" : summary.maxDrawdownPct > 10 ? "text-amber-400" : "text-emerald-400"} testId="max-drawdown" />
        <MetricCard label="Current Drawdown" value={`${summary.currentDrawdownPct.toFixed(1)}%`} sub="From peak equity" icon={Activity} valueClass={summary.currentDrawdownPct > 10 ? "text-red-400" : "text-amber-400"} testId="current-drawdown" />
        <MetricCard label="Sharpe Ratio" value={summary.sharpeRatio.toFixed(2)} sub="Annualized (0% RF)" icon={Target} valueClass={summary.sharpeRatio > 1 ? "text-emerald-400" : summary.sharpeRatio > 0 ? "text-amber-400" : "text-red-400"} testId="sharpe" />
        <MetricCard label="Daily Volatility" value={formatCurrency(summary.dailyVolatility)} sub="Std dev of daily PnL" icon={Zap} testId="volatility" />
        <MetricCard label="VaR (95%, 1-day)" value={formatCurrency(summary.var95Daily)} sub="Historical simulation" icon={AlertTriangle} valueClass="text-red-400" testId="var95" />
        <MetricCard label="Leverage Exposure" value={formatCurrency(summary.leverageExposure)} sub="Open futures notional" icon={DollarSign} valueClass={summary.leverageExposure > 50000 ? "text-amber-400" : ""} testId="leverage" />
        <MetricCard label="Funding Cost 7D" value={formatCurrency(summary.fundingCost7d)} sub={`30D: ${formatCurrency(summary.fundingCost30d)}`} icon={TrendingDown} valueClass="text-red-400" testId="funding-7d" />
        <MetricCard label="Largest Single Loss" value={formatCurrency(summary.largestSingleLoss)} sub={`Best win: ${formatCurrency(summary.largestSingleWin)}`} icon={TrendingDown} valueClass="text-red-400" testId="largest-loss" />
      </div>

      {/* Drawdown gauges */}
      <div className="bg-card border border-card-border rounded-xl p-5">
        <h3 className="text-sm font-semibold mb-4">Drawdown Gauges</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <RiskGauge value={summary.maxDrawdownPct} max={50} label="Max Historical Drawdown" color={summary.maxDrawdownPct > 20 ? "text-red-400" : "text-amber-400"} />
          <RiskGauge value={summary.currentDrawdownPct} max={50} label="Current Drawdown from Peak" color={summary.currentDrawdownPct > 10 ? "text-red-400" : "text-muted-foreground"} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Equity Curve */}
        <div className="bg-card border border-card-border rounded-xl p-4">
          <h3 className="text-sm font-semibold mb-4">Equity Curve</h3>
          {equityCurve.length > 1 ? (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={equityCurve}>
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => v.slice(5)} />
                <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "11px" }} formatter={(v: number) => [formatCurrency(v), "Equity"]} />
                <ReferenceLine y={0} stroke="hsl(var(--border))" />
                <Line type="monotone" dataKey="equity" stroke="hsl(38 92% 50%)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">Not enough closed trades</div>
          )}
        </div>

        {/* Drawdown over time */}
        <div className="bg-card border border-card-border rounded-xl p-4">
          <h3 className="text-sm font-semibold mb-4">Drawdown Over Time (%)</h3>
          {equityCurve.length > 1 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={equityCurve} barSize={6}>
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => v.slice(5)} />
                <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "11px" }} formatter={(v: number) => [`${v.toFixed(2)}%`, "Drawdown"]} />
                <Bar dataKey="drawdown" fill="hsl(0 84% 60%)" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">Not enough closed trades</div>
          )}
        </div>

        {/* Concentration risk */}
        <div className="bg-card border border-card-border rounded-xl p-4">
          <h3 className="text-sm font-semibold mb-4">Portfolio Concentration (Open)</h3>
          {concentration.length > 0 ? (
            <div className="flex gap-4">
              <ResponsiveContainer width="50%" height={180}>
                <PieChart>
                  <Pie data={concentration} dataKey="value" nameKey="asset" cx="50%" cy="50%" outerRadius={70} strokeWidth={2}>
                    {concentration.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "11px" }} formatter={(v: number) => [formatCurrency(v), "Value"]} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-1.5 overflow-y-auto max-h-44">
                {concentration.map((c, i) => (
                  <div key={c.asset} className="flex items-center gap-2 text-xs">
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                    <span className="font-mono font-semibold flex-1">{c.asset}</span>
                    <span className="text-muted-foreground">{c.pct.toFixed(1)}%</span>
                    <span className="font-mono">{formatCurrency(c.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-44 flex items-center justify-center text-muted-foreground text-sm">No open positions</div>
          )}
        </div>

        {/* Exchange + Instrument breakdown */}
        <div className="bg-card border border-card-border rounded-xl p-4 space-y-4">
          <h3 className="text-sm font-semibold">Performance Breakdown</h3>
          <div>
            <div className="text-xs text-muted-foreground mb-2 uppercase tracking-wide">By Exchange</div>
            <div className="space-y-1.5">
              {exchangeBreakdown.map((e) => (
                <div key={e.exchange} className="flex items-center gap-3 text-xs">
                  <span className="capitalize w-16 font-medium">{e.exchange}</span>
                  <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.abs(e.pnl) / Math.max(...exchangeBreakdown.map(x => Math.abs(x.pnl))) * 100)}%`, background: e.pnl >= 0 ? "hsl(152 76% 40%)" : "hsl(0 84% 60%)" }} />
                  </div>
                  <span className={cn("font-mono w-20 text-right", pnlColor(e.pnl))}>{formatCurrency(e.pnl)}</span>
                  <span className="text-muted-foreground">{e.trades}T</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-2 uppercase tracking-wide">By Instrument</div>
            <div className="space-y-1.5">
              {instrumentBreakdown.map((e) => (
                <div key={e.type} className="flex items-center gap-3 text-xs">
                  <span className="capitalize w-16 font-medium">{e.type}</span>
                  <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.abs(e.pnl) / Math.max(...instrumentBreakdown.map(x => Math.abs(x.pnl) || 1)) * 100)}%`, background: e.pnl >= 0 ? "hsl(152 76% 40%)" : "hsl(0 84% 60%)" }} />
                  </div>
                  <span className={cn("font-mono w-20 text-right", pnlColor(e.pnl))}>{formatCurrency(e.pnl)}</span>
                  <span className="text-muted-foreground">{e.trades}T</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="flex items-start gap-2 p-3 rounded-xl border border-amber-400/20 bg-amber-400/5 text-xs text-muted-foreground">
        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
        <span>Risk metrics are calculated from your trade history and are <strong className="text-foreground">educational estimates only</strong>. Sharpe ratio assumes 0% risk-free rate. VaR uses historical simulation. This is not financial advice.</span>
      </div>
    </div>
  );
}
