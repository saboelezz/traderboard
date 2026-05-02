import { useGetExchangeStatus, getGetExchangeStatusQueryKey } from "@workspace/api-client-react";
import { useSettings } from "@/lib/settings-context";
import { cn } from "@/lib/utils";
import { RefreshCw, CheckCircle, XCircle, AlertCircle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";

const statusConfig = {
  online: { icon: CheckCircle, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", dot: "bg-emerald-400" },
  offline: { icon: XCircle, color: "text-red-400", bg: "bg-red-400/10 border-red-400/20", dot: "bg-red-400" },
  degraded: { icon: AlertCircle, color: "text-amber-400", bg: "bg-amber-400/10 border-amber-400/20", dot: "bg-amber-400" },
  unknown: { icon: Clock, color: "text-muted-foreground", bg: "bg-muted/10 border-border", dot: "bg-muted-foreground" },
};

export default function ApiStatus() {
  const { t } = useSettings();
  const qc = useQueryClient();
  const { data, isLoading, refetch } = useGetExchangeStatus({
    query: { queryKey: getGetExchangeStatusQueryKey(), refetchInterval: 60000 },
  });

  const handleRefresh = () => {
    qc.invalidateQueries({ queryKey: getGetExchangeStatusQueryKey() });
    refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t.apiStatus.title}</h1>
          <p className="text-muted-foreground text-sm mt-1">{t.apiStatus.description}</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isLoading} data-testid="refresh-status">
          <RefreshCw className={cn("w-4 h-4 me-1.5", isLoading && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {data?.checkedAt && (
        <p className="text-xs text-muted-foreground">
          {t.apiStatus.lastChecked}: {new Date(data.checkedAt).toLocaleTimeString()}
        </p>
      )}

      {isLoading ? (
        <div className="text-center text-muted-foreground py-16">{t.common.loading}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {data?.statuses?.map((s) => {
            const cfg = statusConfig[s.status as keyof typeof statusConfig] ?? statusConfig.unknown;
            const Icon = cfg.icon;
            const statusLabel = t.apiStatus[s.status as keyof typeof t.apiStatus] ?? s.status;

            const Feature = ({ available, label }: { available: boolean; label: string }) => (
              <div className="flex items-center justify-between py-2 border-b border-border/50 last:border-0">
                <span className="text-xs text-muted-foreground">{label}</span>
                <span className={cn("text-xs font-medium", available ? "text-emerald-400" : "text-muted-foreground")}>
                  {available ? t.apiStatus.available : t.apiStatus.unavailable}
                </span>
              </div>
            );

            return (
              <div key={s.exchange} className={cn("border rounded-xl p-5", cfg.bg)} data-testid={`exchange-status-${s.exchange}`}>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <span className={cn("w-2 h-2 rounded-full", cfg.dot)} />
                    <span className="font-bold capitalize">{s.exchange}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Icon className={cn("w-4 h-4", cfg.color)} />
                    <span className={cn("text-sm font-semibold", cfg.color)}>{String(statusLabel)}</span>
                  </div>
                </div>

                {s.latencyMs != null && (
                  <div className="flex items-center gap-1.5 mb-3">
                    <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">
                      {t.apiStatus.latency}: <span className="font-mono font-semibold text-foreground">{s.latencyMs}ms</span>
                    </span>
                  </div>
                )}

                <div>
                  <Feature available={s.spotAvailable} label={t.apiStatus.spot} />
                  <Feature available={s.futuresAvailable} label={t.apiStatus.futures} />
                  <div className="flex items-center justify-between py-2">
                    <span className="text-xs text-muted-foreground">{t.apiStatus.options}</span>
                    <span className="text-xs font-medium text-amber-400">{t.apiStatus.comingSoon}</span>
                  </div>
                </div>

                {s.note && (
                  <div className="mt-3 pt-3 border-t border-border/50">
                    <p className="text-xs text-muted-foreground">{s.note}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Info box */}
      <div className="bg-card border border-card-border rounded-xl p-4">
        <h3 className="text-sm font-semibold mb-2">Data Availability Notice</h3>
        <div className="space-y-2 text-xs text-muted-foreground">
          <p>Spot and futures market data is fetched from public exchange APIs (Binance, Bybit, OKX) — no API keys required.</p>
          <p>Options Greeks (delta, gamma, theta, vega) and margin liquidation data require paid data subscriptions and are not available in the free tier. These features are marked as <span className="text-amber-400 font-medium">Coming Soon</span>.</p>
          <p>All API keys you enter are stored locally on your device and are never transmitted to third parties.</p>
        </div>
      </div>
    </div>
  );
}
