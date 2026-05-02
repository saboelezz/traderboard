import { useDiagnostics } from "@/hooks/use-api";
import { useSettings } from "@/lib/settings-context";
import { cn } from "@/lib/utils";
import { RefreshCw, CheckCircle, XCircle, AlertCircle, Server, Database, Activity, Clock, Cpu, HardDrive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";

const statusConfig = {
  online:      { icon: CheckCircle, color: "text-emerald-400", bg: "bg-emerald-400/10", dot: "bg-emerald-400" },
  ok:          { icon: CheckCircle, color: "text-emerald-400", bg: "bg-emerald-400/10", dot: "bg-emerald-400" },
  offline:     { icon: XCircle,     color: "text-red-400",     bg: "bg-red-400/10",     dot: "bg-red-400"     },
  error:       { icon: XCircle,     color: "text-red-400",     bg: "bg-red-400/10",     dot: "bg-red-400"     },
  available:   { icon: CheckCircle, color: "text-emerald-400", bg: "bg-emerald-400/10", dot: "bg-emerald-400" },
  limited:     { icon: AlertCircle, color: "text-amber-400",   bg: "bg-amber-400/10",   dot: "bg-amber-400"   },
  planned:     { icon: Clock,       color: "text-blue-400",    bg: "bg-blue-400/10",    dot: "bg-blue-400"    },
  unavailable: { icon: XCircle,     color: "text-muted-foreground", bg: "bg-muted", dot: "bg-muted-foreground" },
};

function getConfig(status: string) {
  return statusConfig[status as keyof typeof statusConfig] ?? statusConfig.limited;
}

function LatencyBadge({ ms }: { ms: number | null }) {
  if (ms == null) return <span className="text-xs text-muted-foreground">—</span>;
  const color = ms < 100 ? "text-emerald-400" : ms < 300 ? "text-amber-400" : "text-red-400";
  return <span className={cn("text-xs font-mono font-semibold tabular-nums", color)}>{ms}ms</span>;
}

export default function Diagnostics() {
  const { t } = useSettings();
  const qc = useQueryClient();
  const { data, isLoading, refetch } = useDiagnostics();

  const handleRefresh = () => {
    qc.invalidateQueries({ queryKey: ["diagnostics"] });
    refetch();
  };

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold">{t.diagnostics.title}</h1>
          <p className="text-muted-foreground text-sm mt-1">{t.diagnostics.subtitle}</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isLoading} data-testid="refresh-diagnostics" className="flex-shrink-0">
          <RefreshCw className={cn("w-4 h-4 me-1.5", isLoading && "animate-spin")} />
          <span className="hidden sm:inline">{t.diagnostics.refresh}</span>
        </Button>
      </div>

      {isLoading && !data && (
        <div className="text-center text-muted-foreground py-16">{t.common.loading}</div>
      )}

      {data && (
        <>
          {/* Server stat cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
            {[
              { icon: Server,   label: t.diagnostics.uptime,    value: data.server.uptimeHuman,    sub: data.server.nodeVersion },
              { icon: Cpu,      label: t.diagnostics.memory,    value: `${data.server.memoryUsedMb} MB`, sub: `${t.diagnostics.heap}: ${data.server.memoryHeapMb} MB` },
              {
                icon: Database, label: t.diagnostics.dbLatency,
                value: data.database.latencyMs != null ? `${data.database.latencyMs}ms` : "Error",
                sub: data.database.status === "ok" ? t.diagnostics.connected : "Error",
                valueColor: data.database.status === "ok" ? (data.database.latencyMs! < 100 ? "text-emerald-400" : "text-amber-400") : "text-red-400",
              },
              {
                icon: Clock, label: t.diagnostics.lastTrade,
                value: data.database.lastTradeAt ? new Date(data.database.lastTradeAt).toLocaleDateString() : "None",
                sub: data.database.lastTradeAt ? new Date(data.database.lastTradeAt).toLocaleTimeString() : "",
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.label} className="bg-card border border-card-border rounded-xl p-3 md:p-4">
                  <div className="flex items-start justify-between mb-2 gap-1">
                    <span className="text-xs text-muted-foreground leading-tight">{card.label}</span>
                    <Icon className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                  </div>
                  <div className={cn("text-base md:text-lg font-bold font-mono tabular-nums", (card as { valueColor?: string }).valueColor)}>
                    {card.value}
                  </div>
                  {card.sub && <div className="text-xs text-muted-foreground mt-0.5 leading-tight truncate">{card.sub}</div>}
                </div>
              );
            })}
          </div>

          {/* Exchange endpoints */}
          <div className="bg-card border border-card-border rounded-xl p-4 md:p-5">
            <div className="flex items-center gap-2 mb-4">
              <Activity className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-semibold">{t.diagnostics.endpoints}</h3>
            </div>
            <div className="space-y-1">
              {data.exchanges.map((ex) => {
                const cfg = getConfig(ex.status);
                const Icon = cfg.icon;
                return (
                  <div key={ex.name} className="flex items-center justify-between py-2.5 border-b border-border/50 last:border-0 gap-2" data-testid={`diag-exchange-${ex.name.toLowerCase()}`}>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={cn("w-2 h-2 rounded-full flex-shrink-0", cfg.dot)} />
                      <div className="min-w-0">
                        <span className="text-sm font-semibold">{ex.name}</span>
                        <span className="text-xs text-muted-foreground ms-1.5 hidden sm:inline truncate">{ex.endpoint}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 md:gap-3 flex-shrink-0">
                      <span className="text-xs text-muted-foreground hidden lg:block">{ex.dataType}</span>
                      <LatencyBadge ms={ex.latencyMs} />
                      <div className="flex items-center gap-1">
                        <Icon className={cn("w-3.5 h-3.5", cfg.color)} />
                        <span className={cn("text-xs font-semibold capitalize hidden sm:inline", cfg.color)}>{ex.status}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              {new Date(data.server.checkedAt).toLocaleTimeString()} · {t.diagnostics.autoRefresh}
            </p>
          </div>

          {/* Data quality */}
          <div className="bg-card border border-card-border rounded-xl p-4 md:p-5">
            <div className="flex items-center gap-2 mb-4">
              <HardDrive className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-semibold">{t.diagnostics.dataQuality}</h3>
            </div>
            <div className="space-y-2">
              {data.dataQuality.map((dq) => {
                const cfg = getConfig(dq.status);
                const Icon = cfg.icon;
                return (
                  <div key={dq.metric} className={cn("flex items-start gap-3 p-3 rounded-lg", cfg.bg)}>
                    <Icon className={cn("w-4 h-4 flex-shrink-0 mt-0.5", cfg.color)} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold">{dq.metric}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{dq.note}</div>
                    </div>
                    <span className={cn("text-xs font-semibold capitalize px-2 py-0.5 rounded-full flex-shrink-0", cfg.color, cfg.bg)}>
                      {dq.status.replace(/_/g, " ")}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Roadmap */}
          <div className="bg-card border border-card-border rounded-xl p-4 md:p-5">
            <h3 className="text-sm font-semibold mb-4">{t.diagnostics.roadmap}</h3>
            <div className="space-y-3">
              {[
                { milestone: "MVP — Lite Tier",      status: "done",         desc: "Portfolio tracking, PnL history, positions, CSV import, API health, Insights, Settings" },
                { milestone: "Pro Enhancements",      status: "in-progress",  desc: "Risk dashboard, backtesting sandbox, enhanced AI insights, WebSocket streaming" },
                { milestone: "AI Integration",        status: "planned",      desc: "GPT-powered trade summaries, carry trade detection, ML-based position sizing" },
                { milestone: "HFT Infrastructure",   status: "coming-soon",  desc: "Co-location feeds, tick-level data, ultra-low latency WebSocket, liquidation maps" },
              ].map((item) => {
                const colors = {
                  done:          "text-emerald-400 bg-emerald-400/10",
                  "in-progress": "text-amber-400 bg-amber-400/10",
                  planned:       "text-blue-400 bg-blue-400/10",
                  "coming-soon": "text-muted-foreground bg-muted",
                };
                const labels = { done: "✓ Done", "in-progress": "⚡ Active", planned: "📋 Planned", "coming-soon": "🔮 Future" };
                return (
                  <div key={item.milestone} className="flex items-start gap-3">
                    <span className={cn("text-xs px-2 py-0.5 rounded-full font-semibold whitespace-nowrap mt-0.5 flex-shrink-0", colors[item.status as keyof typeof colors])}>
                      {labels[item.status as keyof typeof labels]}
                    </span>
                    <div>
                      <div className="text-sm font-semibold">{item.milestone}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{item.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
