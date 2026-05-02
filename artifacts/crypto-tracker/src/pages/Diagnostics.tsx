import { useDiagnostics } from "@/hooks/use-api";
import { useSettings } from "@/lib/settings-context";
import { cn } from "@/lib/utils";
import { RefreshCw, CheckCircle, XCircle, AlertCircle, Server, Database, Activity, Clock, Cpu, HardDrive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";

const statusConfig = {
  online: { icon: CheckCircle, color: "text-emerald-400", bg: "bg-emerald-400/10", dot: "bg-emerald-400" },
  ok: { icon: CheckCircle, color: "text-emerald-400", bg: "bg-emerald-400/10", dot: "bg-emerald-400" },
  offline: { icon: XCircle, color: "text-red-400", bg: "bg-red-400/10", dot: "bg-red-400" },
  error: { icon: XCircle, color: "text-red-400", bg: "bg-red-400/10", dot: "bg-red-400" },
  available: { icon: CheckCircle, color: "text-emerald-400", bg: "bg-emerald-400/10", dot: "bg-emerald-400" },
  limited: { icon: AlertCircle, color: "text-amber-400", bg: "bg-amber-400/10", dot: "bg-amber-400" },
  planned: { icon: Clock, color: "text-blue-400", bg: "bg-blue-400/10", dot: "bg-blue-400" },
  unavailable: { icon: XCircle, color: "text-muted-foreground", bg: "bg-muted", dot: "bg-muted-foreground" },
};

function getConfig(status: string) {
  return statusConfig[status as keyof typeof statusConfig] ?? statusConfig.limited;
}

function LatencyBadge({ ms }: { ms: number | null }) {
  if (ms == null) return <span className="text-xs text-muted-foreground">—</span>;
  const color = ms < 100 ? "text-emerald-400" : ms < 300 ? "text-amber-400" : "text-red-400";
  return <span className={cn("text-xs font-mono font-semibold", color)}>{ms}ms</span>;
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
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Diagnostics</h1>
          <p className="text-muted-foreground text-sm mt-1">
            System health, API latency, data freshness, and infrastructure status
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isLoading} data-testid="refresh-diagnostics">
          <RefreshCw className={cn("w-4 h-4 me-1.5", isLoading && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {isLoading && !data && (
        <div className="text-center text-muted-foreground py-16">{t.common.loading}</div>
      )}

      {data && (
        <>
          {/* Server stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { icon: Server, label: "Server Uptime", value: data.server.uptimeHuman, sub: data.server.nodeVersion },
              { icon: Cpu, label: "Memory (RSS)", value: `${data.server.memoryUsedMb} MB`, sub: `Heap: ${data.server.memoryHeapMb} MB` },
              { icon: Database, label: "DB Latency", value: data.database.latencyMs != null ? `${data.database.latencyMs}ms` : "Error", sub: data.database.status === "ok" ? "Connected" : "Error", valueColor: data.database.status === "ok" ? (data.database.latencyMs! < 100 ? "text-emerald-400" : "text-amber-400") : "text-red-400" },
              { icon: Clock, label: "Last Trade", value: data.database.lastTradeAt ? new Date(data.database.lastTradeAt).toLocaleDateString() : "None", sub: data.database.lastTradeAt ? new Date(data.database.lastTradeAt).toLocaleTimeString() : "" },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.label} className="bg-card border border-card-border rounded-xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-muted-foreground">{card.label}</span>
                    <Icon className="w-4 h-4 text-muted-foreground" />
                  </div>
                  <div className={cn("text-lg font-bold font-mono", (card as { valueColor?: string }).valueColor)}>{card.value}</div>
                  {card.sub && <div className="text-xs text-muted-foreground mt-0.5">{card.sub}</div>}
                </div>
              );
            })}
          </div>

          {/* Exchange endpoints */}
          <div className="bg-card border border-card-border rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <Activity className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-semibold">Exchange API Endpoints</h3>
            </div>
            <div className="space-y-2">
              {data.exchanges.map((ex) => {
                const cfg = getConfig(ex.status);
                const Icon = cfg.icon;
                return (
                  <div key={ex.name} className="flex items-center justify-between py-2.5 border-b border-border/50 last:border-0" data-testid={`diag-exchange-${ex.name.toLowerCase()}`}>
                    <div className="flex items-center gap-3">
                      <span className={cn("w-2 h-2 rounded-full flex-shrink-0", cfg.dot)} />
                      <div>
                        <span className="text-sm font-semibold">{ex.name}</span>
                        <span className="text-xs text-muted-foreground ms-2">{ex.endpoint}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-xs text-muted-foreground hidden md:block">{ex.dataType}</span>
                      <LatencyBadge ms={ex.latencyMs} />
                      <div className="flex items-center gap-1">
                        <Icon className={cn("w-4 h-4", cfg.color)} />
                        <span className={cn("text-xs font-semibold capitalize", cfg.color)}>{ex.status}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Last checked: {new Date(data.server.checkedAt).toLocaleTimeString()} · Auto-refreshes every 30s
            </p>
          </div>

          {/* Data quality */}
          <div className="bg-card border border-card-border rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <HardDrive className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-semibold">Data Quality & Availability</h3>
            </div>
            <div className="space-y-2">
              {data.dataQuality.map((dq) => {
                const cfg = getConfig(dq.status);
                const Icon = cfg.icon;
                return (
                  <div key={dq.metric} className={cn("flex items-start gap-3 p-3 rounded-lg border", cfg.bg, "border-transparent")}>
                    <Icon className={cn("w-4 h-4 flex-shrink-0 mt-0.5", cfg.color)} />
                    <div>
                      <div className="text-sm font-semibold">{dq.metric}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{dq.note}</div>
                    </div>
                    <span className={cn("ms-auto text-xs font-medium capitalize px-2 py-0.5 rounded-full flex-shrink-0", cfg.color, cfg.bg)}>
                      {dq.status.replace(/_/g, " ")}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Roadmap */}
          <div className="bg-card border border-card-border rounded-xl p-5">
            <h3 className="text-sm font-semibold mb-4">Infrastructure Roadmap</h3>
            <div className="space-y-3">
              {[
                { milestone: "MVP — Lite Tier", status: "done", desc: "Portfolio tracking, PnL history, positions, CSV import, API health, Insights, Settings" },
                { milestone: "Pro Enhancements", status: "in-progress", desc: "Risk dashboard, backtesting sandbox, enhanced AI insights, WebSocket streaming" },
                { milestone: "AI Integration", status: "planned", desc: "GPT-powered trade summaries, carry trade detection, ML-based position sizing" },
                { milestone: "HFT Infrastructure", status: "coming-soon", desc: "Co-location feeds, tick-level data, ultra-low latency WebSocket, liquidation maps" },
              ].map((item) => {
                const statusColors = {
                  done: "text-emerald-400 bg-emerald-400/10",
                  "in-progress": "text-amber-400 bg-amber-400/10",
                  planned: "text-blue-400 bg-blue-400/10",
                  "coming-soon": "text-muted-foreground bg-muted",
                };
                return (
                  <div key={item.milestone} className="flex items-start gap-3">
                    <span className={cn("text-xs px-2 py-0.5 rounded-full font-semibold whitespace-nowrap mt-0.5 flex-shrink-0", statusColors[item.status as keyof typeof statusColors])}>
                      {item.status === "done" ? "✓ Done" : item.status === "in-progress" ? "⚡ Active" : item.status === "planned" ? "📋 Planned" : "🔮 Future"}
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
