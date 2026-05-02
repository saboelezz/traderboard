import { useGetPositions, getGetPositionsQueryKey } from "@workspace/api-client-react";
import { useSettings } from "@/lib/settings-context";
import { formatCurrency, pnlColor, pnlBg } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AlertCircle } from "lucide-react";

export default function Positions() {
  const { t } = useSettings();
  const { data, isLoading } = useGetPositions(
    {},
    { query: { queryKey: getGetPositionsQueryKey({}) } }
  );

  const positions = data?.positions ?? [];
  const spot = positions.filter((p) => p.instrumentType === "spot");
  const futures = positions.filter((p) => p.instrumentType === "futures");
  const options = positions.filter((p) => p.instrumentType === "options");

  const PositionCard = ({ pos }: { pos: (typeof positions)[0] }) => (
    <div className="bg-card border border-card-border rounded-xl p-4 hover:border-primary/30 transition-colors" data-testid={`position-${pos.id}`}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="font-mono font-bold text-sm">{pos.symbol}</div>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground capitalize">{pos.exchange}</span>
            <span className={cn(
              "text-xs px-2 py-0.5 rounded-full font-medium",
              pos.direction.includes("long") || pos.direction === "buy" ? "bg-emerald-400/10 text-emerald-400" : "bg-red-400/10 text-red-400"
            )}>{pos.direction.replace(/_/g, " ")}</span>
          </div>
        </div>
        {pos.unrealizedPnl != null && (
          <span className={cn("text-sm font-bold font-mono px-2 py-1 rounded-lg", pnlBg(pos.unrealizedPnl))}>
            {formatCurrency(pos.unrealizedPnl)}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <div className="text-muted-foreground">{t.positions.size}</div>
          <div className="font-mono font-semibold">{pos.positionSize}</div>
        </div>
        <div>
          <div className="text-muted-foreground">{t.positions.entryPrice}</div>
          <div className="font-mono font-semibold">{formatCurrency(pos.entryPrice)}</div>
        </div>
        {pos.currentPrice && (
          <div>
            <div className="text-muted-foreground">{t.positions.currentPrice}</div>
            <div className="font-mono font-semibold">{formatCurrency(pos.currentPrice)}</div>
          </div>
        )}
        {pos.unrealizedPnlPct != null && (
          <div>
            <div className="text-muted-foreground">Change</div>
            <div className={cn("font-mono font-semibold", pnlColor(pos.unrealizedPnlPct))}>
              {pos.unrealizedPnlPct > 0 ? "+" : ""}{pos.unrealizedPnlPct.toFixed(2)}%
            </div>
          </div>
        )}
        {pos.leverage && (
          <div>
            <div className="text-muted-foreground">{t.positions.leverage}</div>
            <div className="font-mono font-semibold">{pos.leverage}x</div>
          </div>
        )}
        {pos.expiry && (
          <div>
            <div className="text-muted-foreground">{t.positions.expiry}</div>
            <div className="font-mono font-semibold">{pos.expiry}</div>
          </div>
        )}
        {pos.strikePrice && (
          <div>
            <div className="text-muted-foreground">{t.positions.strike}</div>
            <div className="font-mono font-semibold">{formatCurrency(pos.strikePrice)}</div>
          </div>
        )}
      </div>

      {pos.instrumentType === "options" && (
        <div className="mt-3 pt-3 border-t border-border">
          <div className="flex items-center gap-2 text-xs text-amber-400">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>{t.positions.greeksComingSoon}</span>
          </div>
        </div>
      )}
    </div>
  );

  const Section = ({ title, items, badge }: { title: string; items: typeof positions; badge: string }) => (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{items.length}</span>
        {badge && <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary">{badge}</span>}
      </div>
      {items.length === 0 ? (
        <div className="text-sm text-muted-foreground py-6 text-center border border-dashed border-border rounded-xl">{t.positions.noPositions}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {items.map((p) => <PositionCard key={p.id} pos={p} />)}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t.positions.title}</h1>
        {data && (
          <div className="text-sm text-muted-foreground">
            {t.positions.unrealizedPnl}: <span className={cn("font-bold font-mono", pnlColor(data.totalUnrealizedPnl))}>{formatCurrency(data.totalUnrealizedPnl)}</span>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="text-center text-muted-foreground py-16">{t.common.loading}</div>
      ) : (
        <div className="space-y-8">
          <Section title={t.common.spot} items={spot} badge="" />
          <Section title={t.common.futures} items={futures} badge="" />
          <Section title={t.common.options} items={options} badge="Greeks: Coming Soon" />
        </div>
      )}
    </div>
  );
}
