import { useState } from "react";
import { useGetTrades, useCreateTrade, useDeleteTrade, getGetTradesQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useSettings } from "@/lib/settings-context";
import { formatCurrency, formatDate, pnlColor, pnlBg } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Plus, Trash2, Filter, ChevronLeft, ChevronRight } from "lucide-react";
import { useForm } from "react-hook-form";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import type { GetTradesParams, CreateTradeRequest } from "@workspace/api-client-react";

const EXCHANGES = ["binance", "bybit", "okx", "manual"];
const INSTRUMENT_TYPES = ["spot", "futures", "options"];
const DIRECTIONS = ["buy", "sell", "open_long", "open_short", "close_long", "close_short"];

export default function Trades() {
  const { t } = useSettings();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<GetTradesParams>({ page: 1, limit: 20 });

  const params: GetTradesParams = { ...filters, page, limit: 20 };
  const { data, isLoading } = useGetTrades(params, {
    query: { queryKey: getGetTradesQueryKey(params) },
  });

  const createTrade = useCreateTrade();
  const deleteTrade = useDeleteTrade();

  const { register, handleSubmit, reset, setValue, watch } = useForm<CreateTradeRequest>({
    defaultValues: {
      timestamp: new Date().toISOString().slice(0, 16),
      exchange: "manual",
      instrumentType: "spot",
      direction: "buy",
      fees: 0,
    },
  });

  const instrumentType = watch("instrumentType");

  const onSubmit = (data: CreateTradeRequest) => {
    createTrade.mutate(
      { data: { ...data, timestamp: new Date(data.timestamp as unknown as string).toISOString() } },
      {
        onSuccess: () => {
          toast({ title: "Trade added" });
          setAddOpen(false);
          reset();
          qc.invalidateQueries({ queryKey: getGetTradesQueryKey() });
        },
        onError: () => toast({ title: "Failed to add trade", variant: "destructive" }),
      }
    );
  };

  const handleDelete = (id: number) => {
    deleteTrade.mutate(
      { id },
      {
        onSuccess: () => {
          toast({ title: "Trade deleted" });
          setDeleteId(null);
          qc.invalidateQueries({ queryKey: getGetTradesQueryKey() });
        },
      }
    );
  };

  const totalPages = Math.ceil((data?.total ?? 0) / 20);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t.trades.title}</h1>
        <Button data-testid="add-trade-button" onClick={() => setAddOpen(true)} size="sm">
          <Plus className="w-4 h-4 me-1" />
          {t.trades.addTrade}
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 bg-card border border-card-border rounded-xl p-3">
        <Filter className="w-4 h-4 text-muted-foreground mt-2" />
        <Select onValueChange={(v) => setFilters((f) => ({ ...f, exchange: v === "all" ? undefined : v }))}>
          <SelectTrigger className="w-32 h-8 text-xs" data-testid="filter-exchange">
            <SelectValue placeholder={t.trades.exchange} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t.trades.all}</SelectItem>
            {EXCHANGES.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select onValueChange={(v) => setFilters((f) => ({ ...f, instrumentType: v === "all" ? undefined : v as "spot" | "futures" | "options" }))}>
          <SelectTrigger className="w-32 h-8 text-xs" data-testid="filter-type">
            <SelectValue placeholder={t.trades.type} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t.trades.all}</SelectItem>
            {INSTRUMENT_TYPES.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input
          placeholder={t.trades.asset}
          className="w-24 h-8 text-xs"
          onChange={(e) => setFilters((f) => ({ ...f, asset: e.target.value || undefined }))}
        />
        <Input type="date" className="w-36 h-8 text-xs" onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value || undefined }))} />
        <Input type="date" className="w-36 h-8 text-xs" onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value || undefined }))} />
      </div>

      {/* Table */}
      <div className="bg-card border border-card-border rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-start px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">{t.trades.timestamp}</th>
                <th className="text-start px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">{t.trades.exchange}</th>
                <th className="text-start px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">{t.trades.symbol}</th>
                <th className="text-start px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">{t.trades.direction}</th>
                <th className="text-end px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">{t.trades.size}</th>
                <th className="text-end px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">{t.trades.entryPrice}</th>
                <th className="text-end px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">{t.trades.fees}</th>
                <th className="text-end px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">{t.trades.pnl}</th>
                <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">{t.trades.status}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={10} className="text-center py-12 text-muted-foreground">{t.common.loading}</td></tr>
              ) : !data?.trades?.length ? (
                <tr><td colSpan={10} className="text-center py-12 text-muted-foreground">{t.trades.noTrades}</td></tr>
              ) : (
                data.trades.map((trade) => (
                  <tr key={trade.id} className="border-b border-border/50 hover:bg-accent/30 transition-colors" data-testid={`trade-row-${trade.id}`}>
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">{formatDate(trade.timestamp)}</td>
                    <td className="px-4 py-3">
                      <span className="text-xs px-2 py-0.5 rounded bg-muted font-medium capitalize">{trade.exchange}</span>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-xs">{trade.symbol}</td>
                    <td className="px-4 py-3">
                      <span className={cn(
                        "text-xs px-2 py-0.5 rounded-full font-medium capitalize",
                        trade.direction.includes("long") || trade.direction === "buy" ? "bg-emerald-400/10 text-emerald-400" : "bg-red-400/10 text-red-400"
                      )}>{trade.direction.replace(/_/g, " ")}</span>
                    </td>
                    <td className="px-4 py-3 text-end font-mono text-xs">{trade.positionSize}</td>
                    <td className="px-4 py-3 text-end font-mono text-xs">{formatCurrency(trade.entryPrice)}</td>
                    <td className="px-4 py-3 text-end font-mono text-xs text-red-400">{formatCurrency(-trade.fees)}</td>
                    <td className={cn("px-4 py-3 text-end font-mono text-xs font-semibold", pnlColor(trade.realizedPnl))}>
                      {trade.realizedPnl != null ? formatCurrency(trade.realizedPnl) : "—"}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={cn("text-xs px-2 py-0.5 rounded-full", trade.isOpen ? "bg-blue-400/10 text-blue-400" : "bg-muted text-muted-foreground")}>
                        {trade.isOpen ? t.trades.open : t.trades.closed}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        data-testid={`delete-trade-${trade.id}`}
                        onClick={() => setDeleteId(trade.id)}
                        className="text-muted-foreground hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border">
            <span className="text-xs text-muted-foreground">{t.trades.page} {page} {t.trades.of} {totalPages}</span>
            <div className="flex gap-1">
              <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Button variant="ghost" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Add Trade Modal */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t.addTrade.title}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">{t.addTrade.exchange}</Label>
                <Select defaultValue="manual" onValueChange={(v) => setValue("exchange", v as "binance" | "bybit" | "okx" | "manual")}>
                  <SelectTrigger data-testid="add-exchange">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXCHANGES.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">{t.addTrade.instrumentType}</Label>
                <Select defaultValue="spot" onValueChange={(v) => setValue("instrumentType", v as "spot" | "futures" | "options")}>
                  <SelectTrigger data-testid="add-instrument-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INSTRUMENT_TYPES.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-xs">{t.addTrade.timestamp}</Label>
              <Input type="datetime-local" {...register("timestamp")} data-testid="add-timestamp" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">{t.addTrade.asset}</Label>
                <Input {...register("asset")} placeholder="BTC" data-testid="add-asset" />
              </div>
              <div>
                <Label className="text-xs">{t.addTrade.symbol}</Label>
                <Input {...register("symbol")} placeholder="BTCUSDT" data-testid="add-symbol" />
              </div>
            </div>

            <div>
              <Label className="text-xs">{t.addTrade.direction}</Label>
              <Select defaultValue="buy" onValueChange={(v) => setValue("direction", v as CreateTradeRequest["direction"])}>
                <SelectTrigger data-testid="add-direction">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DIRECTIONS.map((d) => <SelectItem key={d} value={d}>{d.replace(/_/g, " ")}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">{t.addTrade.positionSize}</Label>
                <Input type="number" step="any" {...register("positionSize", { valueAsNumber: true })} data-testid="add-size" />
              </div>
              <div>
                <Label className="text-xs">{t.addTrade.entryPrice}</Label>
                <Input type="number" step="any" {...register("entryPrice", { valueAsNumber: true })} data-testid="add-entry" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">{t.addTrade.exitPrice}</Label>
                <Input type="number" step="any" {...register("exitPrice", { valueAsNumber: true })} data-testid="add-exit" />
              </div>
              <div>
                <Label className="text-xs">{t.addTrade.fees}</Label>
                <Input type="number" step="any" defaultValue={0} {...register("fees", { valueAsNumber: true })} data-testid="add-fees" />
              </div>
            </div>

            <div>
              <Label className="text-xs">{t.addTrade.realizedPnl}</Label>
              <Input type="number" step="any" {...register("realizedPnl", { valueAsNumber: true })} data-testid="add-pnl" />
            </div>

            <div>
              <Label className="text-xs">{t.addTrade.remarks}</Label>
              <Input {...register("remarks")} data-testid="add-remarks" />
            </div>

            {instrumentType === "options" && (
              <div className="grid grid-cols-2 gap-3 p-3 border border-border rounded-lg">
                <div>
                  <Label className="text-xs">{t.addTrade.expiry}</Label>
                  <Input {...register("expiry")} placeholder="2025-06-28" data-testid="add-expiry" />
                </div>
                <div>
                  <Label className="text-xs">{t.addTrade.strikePrice}</Label>
                  <Input type="number" step="any" {...register("strikePrice", { valueAsNumber: true })} data-testid="add-strike" />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs">{t.addTrade.optionType}</Label>
                  <Select onValueChange={(v) => setValue("optionType", v as "call" | "put")}>
                    <SelectTrigger data-testid="add-option-type">
                      <SelectValue placeholder="call / put" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="call">Call</SelectItem>
                      <SelectItem value="put">Put</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <Button type="submit" disabled={createTrade.isPending} className="w-full" data-testid="submit-trade">
              {createTrade.isPending ? t.addTrade.submitting : t.addTrade.submit}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <Dialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t.trades.confirmDelete}</DialogTitle>
          </DialogHeader>
          <div className="flex gap-2 justify-end mt-2">
            <Button variant="outline" onClick={() => setDeleteId(null)} data-testid="cancel-delete">{t.trades.cancel}</Button>
            <Button
              variant="destructive"
              onClick={() => deleteId && handleDelete(deleteId)}
              disabled={deleteTrade.isPending}
              data-testid="confirm-delete"
            >
              {t.trades.delete}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
