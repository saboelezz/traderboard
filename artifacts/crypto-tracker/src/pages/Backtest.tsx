import { useState } from "react";
import { useBacktest } from "@/hooks/use-api";
import type { BacktestParams } from "@/hooks/use-api";
import { useSettings } from "@/lib/settings-context";
import { formatCurrency, pnlColor } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  ReferenceLine, Legend, BarChart, Bar, Cell,
} from "recharts";
import { Play, AlertTriangle, TrendingUp, TrendingDown, Trophy, BarChart2, Zap } from "lucide-react";

const SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT"];

export default function Backtest() {
  const { t } = useSettings();
  const [params, setParams] = useState<BacktestParams>({
    symbol: "BTCUSDT",
    strategy: "sma_crossover",
    fastPeriod: 10,
    slowPeriod: 30,
    initialCapital: 10000,
    days: 90,
  });
  const [runKey, setRunKey] = useState(0);
  const [enabled, setEnabled] = useState(false);

  const { data, isLoading, error } = useBacktest({ ...params, _key: runKey } as BacktestParams, enabled);

  const strategies = [
    { value: "sma_crossover", label: "SMA Crossover", desc: "Buy when fast SMA crosses above slow SMA, sell when it crosses below" },
    { value: "rsi_mean_revert", label: "RSI Mean Reversion", desc: "Buy when RSI < 30 (oversold), sell when RSI > 70 (overbought)" },
  ];
  const strategy = strategies.find((s) => s.value === params.strategy);

  const handleRun = () => {
    setRunKey((k) => k + 1);
    setEnabled(true);
  };

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-xl md:text-2xl font-bold">{t.backtest.title}</h1>
          <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">Pro</span>
        </div>
        <p className="text-muted-foreground text-sm mt-1">{t.backtest.subtitle}</p>
      </div>

      {/* Config panel */}
      <div className="bg-card border border-card-border rounded-xl p-4 md:p-5">
        <h3 className="text-sm font-semibold mb-4">{t.backtest.config}</h3>
        {/* Single column on mobile, 2 cols on sm, 3 on md+ */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <div>
            <Label className="text-xs mb-1.5 block">{t.backtest.symbol}</Label>
            <Select value={params.symbol} onValueChange={(v) => setParams((p) => ({ ...p, symbol: v }))}>
              <SelectTrigger data-testid="bt-symbol"><SelectValue /></SelectTrigger>
              <SelectContent>{SYMBOLS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs mb-1.5 block">{t.backtest.strategy}</Label>
            <Select value={params.strategy} onValueChange={(v) => setParams((p) => ({ ...p, strategy: v }))}>
              <SelectTrigger data-testid="bt-strategy"><SelectValue /></SelectTrigger>
              <SelectContent>
                {strategies.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs mb-1.5 block">{t.backtest.period}</Label>
            <Select value={String(params.days)} onValueChange={(v) => setParams((p) => ({ ...p, days: parseInt(v) }))}>
              <SelectTrigger data-testid="bt-days"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="30">30</SelectItem>
                <SelectItem value="90">90</SelectItem>
                <SelectItem value="180">180</SelectItem>
                <SelectItem value="365">365</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs mb-1.5 block">
              {params.strategy === "sma_crossover" ? t.backtest.fastPeriod : "RSI Period"}
            </Label>
            <Input
              type="number" min={2} max={50} value={params.fastPeriod}
              onChange={(e) => setParams((p) => ({ ...p, fastPeriod: parseInt(e.target.value) || 10 }))}
              data-testid="bt-fast"
            />
          </div>
          {params.strategy === "sma_crossover" && (
            <div>
              <Label className="text-xs mb-1.5 block">{t.backtest.slowPeriod}</Label>
              <Input
                type="number" min={5} max={200} value={params.slowPeriod}
                onChange={(e) => setParams((p) => ({ ...p, slowPeriod: parseInt(e.target.value) || 30 }))}
                data-testid="bt-slow"
              />
            </div>
          )}
          <div>
            <Label className="text-xs mb-1.5 block">{t.backtest.capital}</Label>
            <Input
              type="number" min={100} value={params.initialCapital}
              onChange={(e) => setParams((p) => ({ ...p, initialCapital: parseFloat(e.target.value) || 10000 }))}
              data-testid="bt-capital"
            />
          </div>
        </div>

        {strategy && (
          <p className="text-xs text-muted-foreground mt-3 italic">{strategy.desc}. Fee: 0.1% / trade.</p>
        )}

        <Button onClick={handleRun} disabled={isLoading} className="mt-4 w-full sm:w-auto" data-testid="bt-run">
          <Play className="w-4 h-4 me-2" />
          {isLoading ? t.backtest.running : t.backtest.runButton}
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl border border-red-400/30 bg-red-400/5 text-sm text-red-400">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          {(error as Error).message}
        </div>
      )}

      {data && (
        <>
          {/* Summary cards — 2 cols on mobile */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
            {[
              { label: t.backtest.totalReturn, value: `${data.summary.totalReturn >= 0 ? "+" : ""}${data.summary.totalReturn.toFixed(2)}%`, icon: TrendingUp, color: pnlColor(data.summary.totalReturn) },
              { label: t.backtest.vsBuyHold, value: `${(data.summary.totalReturn - data.summary.buyHoldReturn).toFixed(2)}%`, icon: BarChart2, color: pnlColor(data.summary.totalReturn - data.summary.buyHoldReturn) },
              { label: t.backtest.maxDrawdown, value: `${data.summary.maxDrawdownPct.toFixed(1)}%`, icon: TrendingDown, color: "text-red-400" },
              { label: t.backtest.sharpe, value: data.summary.sharpeRatio.toFixed(2), icon: Zap, color: data.summary.sharpeRatio > 1 ? "text-emerald-400" : "text-amber-400" },
              { label: t.backtest.winRate, value: `${data.summary.winRate.toFixed(1)}%`, icon: Trophy, color: data.summary.winRate >= 50 ? "text-emerald-400" : "text-red-400" },
              { label: t.backtest.finalEquity, value: formatCurrency(data.summary.finalEquity), icon: TrendingUp, color: pnlColor(data.summary.totalReturn) },
              { label: t.backtest.totalPnl, value: formatCurrency(data.summary.totalPnl), icon: BarChart2, color: pnlColor(data.summary.totalPnl) },
              { label: t.backtest.trades, value: `${data.summary.totalTrades} (${data.summary.wins}W/${data.summary.losses}L)`, icon: Trophy, color: "" },
            ].map((m) => (
              <div key={m.label} className="bg-card border border-card-border rounded-xl p-3">
                <div className="flex items-center justify-between mb-1 gap-1">
                  <span className="text-xs text-muted-foreground leading-tight">{m.label}</span>
                  <m.icon className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                </div>
                <div className={cn("text-base md:text-lg font-bold font-mono", m.color)}>{m.value}</div>
              </div>
            ))}
          </div>

          {/* Comparison banner */}
          <div className={cn("flex items-start gap-2 p-3 rounded-xl border text-sm font-medium",
            data.summary.totalReturn > data.summary.buyHoldReturn
              ? "border-emerald-400/30 bg-emerald-400/5 text-emerald-400"
              : "border-amber-400/30 bg-amber-400/5 text-amber-400"
          )}>
            {data.summary.totalReturn > data.summary.buyHoldReturn
              ? <>{t.backtest.outperformed} {(data.summary.totalReturn - data.summary.buyHoldReturn).toFixed(2)}% ({params.days}d).</>
              : <>{t.backtest.underperformed} Buy &amp; Hold: {data.summary.buyHoldReturn.toFixed(2)}%.</>}
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-4">
            <div className="bg-card border border-card-border rounded-xl p-4">
              <h3 className="text-sm font-semibold mb-4">{t.backtest.equityCurve}</h3>
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={data.equityCurve}>
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => v.slice(5)} />
                  <YAxis yAxisId="left" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} width={42} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} width={42} />
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "11px" }} formatter={(v: number, name: string) => [formatCurrency(v), name === "equity" ? "Portfolio" : "Price"]} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Line yAxisId="left" type="monotone" dataKey="equity" stroke="hsl(38 92% 50%)" strokeWidth={2} dot={false} name="equity" />
                  <Line yAxisId="right" type="monotone" dataKey="price" stroke="hsl(175 60% 35%)" strokeWidth={1} dot={false} strokeDasharray="4 2" name="price" />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-card border border-card-border rounded-xl p-4">
              <h3 className="text-sm font-semibold mb-4">{t.backtest.pnlDistribution}</h3>
              {data.trades.filter(tr => tr.action === "sell").length > 0 ? (
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={data.trades.filter(tr => tr.action === "sell")} barSize={12}>
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => v.slice(5)} />
                    <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} width={42} />
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "11px" }} formatter={(v: number) => [formatCurrency(v), "Trade PnL"]} />
                    <ReferenceLine y={0} stroke="hsl(var(--border))" />
                    <Bar dataKey="pnl" radius={[3, 3, 0, 0]}>
                      {data.trades.filter(tr => tr.action === "sell").map((tr, i) => (
                        <Cell key={i} fill={tr.pnl >= 0 ? "hsl(152 76% 40%)" : "hsl(0 84% 60%)"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-44 flex items-center justify-center text-muted-foreground text-sm">{t.backtest.noCompletedTrades}</div>
              )}
            </div>
          </div>

          {/* Trade list */}
          {data.trades.length > 0 && (
            <div className="bg-card border border-card-border rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <h3 className="text-sm font-semibold">{t.backtest.tradeList} ({data.trades.length})</h3>
              </div>
              <div className="overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-xs min-w-[320px]">
                  <thead className="sticky top-0 bg-muted/80">
                    <tr>
                      <th className="text-start px-4 py-2 text-muted-foreground font-medium">Date</th>
                      <th className="text-start px-4 py-2 text-muted-foreground font-medium">Action</th>
                      <th className="text-end px-4 py-2 text-muted-foreground font-medium">Price</th>
                      <th className="text-end px-4 py-2 text-muted-foreground font-medium">PnL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.trades.map((tr, i) => (
                      <tr key={i} className="border-b border-border/50 hover:bg-accent/30">
                        <td className="px-4 py-2 text-muted-foreground">{tr.date}</td>
                        <td className="px-4 py-2">
                          <span className={cn("px-2 py-0.5 rounded-full font-semibold", tr.action === "buy" ? "bg-emerald-400/10 text-emerald-400" : "bg-red-400/10 text-red-400")}>
                            {tr.action.toUpperCase()}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-end font-mono">{formatCurrency(tr.price)}</td>
                        <td className={cn("px-4 py-2 text-end font-mono font-semibold", tr.pnl !== 0 ? pnlColor(tr.pnl) : "text-muted-foreground")}>
                          {tr.pnl !== 0 ? formatCurrency(tr.pnl) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 p-3 rounded-xl border border-amber-400/20 bg-amber-400/5 text-xs text-muted-foreground">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
            <span>{t.backtest.disclaimer}</span>
          </div>
        </>
      )}

      {!data && !isLoading && (
        <div className="text-center py-12 border border-dashed border-border rounded-xl text-muted-foreground">
          <BarChart2 className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">{t.backtest.noResults}</p>
          <p className="text-xs mt-1 opacity-60">{t.backtest.dataNote}</p>
        </div>
      )}
    </div>
  );
}
