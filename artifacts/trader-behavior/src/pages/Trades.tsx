import { useState } from "react";
import { format } from "date-fns";
import { Search } from "lucide-react";
import { useGetTrades } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination, PaginationContent, PaginationItem } from "@/components/ui/pagination";
import { useI18n } from "@/lib/i18n";

export default function Trades() {
  const { t } = useI18n();
  const [page, setPage] = useState(1);
  const [exchange, setExchange] = useState<string>("");
  const [asset, setAsset] = useState<string>("");
  const limit = 20;

  const { data, isLoading } = useGetTrades({
    page,
    limit,
    exchange: exchange === "all" ? undefined : exchange,
    asset: asset || undefined
  });

  const totalPages = data ? Math.ceil(data.total / limit) : 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t("trades.title")}</h1>
        <p className="text-muted-foreground">{t("trades.subtitle")}</p>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-4 items-end md:items-center">
          <div className="flex-1 w-full space-y-1.5">
            <label className="text-sm font-medium">{t("trades.asset")}</label>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t("trades.searchAsset")}
                className="pl-9"
                value={asset}
                onChange={(e) => { setAsset(e.target.value); setPage(1); }}
              />
            </div>
          </div>

          <div className="w-full md:w-48 space-y-1.5">
            <label className="text-sm font-medium">{t("trades.exchange")}</label>
            <Select value={exchange} onValueChange={(v) => { setExchange(v); setPage(1); }}>
              <SelectTrigger>
                <SelectValue placeholder={t("trades.allExchanges")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("trades.allExchanges")}</SelectItem>
                <SelectItem value="binance">Binance</SelectItem>
                <SelectItem value="bybit">Bybit</SelectItem>
                <SelectItem value="okx">OKX</SelectItem>
                <SelectItem value="manual">Manual</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("trades.date")}</TableHead>
                  <TableHead>{t("trades.symbol")}</TableHead>
                  <TableHead>{t("trades.exchange")}</TableHead>
                  <TableHead>{t("trades.direction")}</TableHead>
                  <TableHead>{t("trades.size")}</TableHead>
                  <TableHead>{t("trades.entryExit")}</TableHead>
                  <TableHead>{t("trades.leverage")}</TableHead>
                  <TableHead>{t("trades.pnl")}</TableHead>
                  <TableHead>{t("trades.fees")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={9} className="py-4"><Skeleton className="h-6 w-full" /></TableCell>
                    </TableRow>
                  ))
                ) : data?.trades?.length ? (
                  data.trades.map((trade) => (
                    <TableRow key={trade.id}>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {format(new Date(trade.timestamp), "MMM d, yyyy HH:mm")}
                      </TableCell>
                      <TableCell className="font-medium">{trade.symbol}</TableCell>
                      <TableCell className="capitalize text-muted-foreground text-sm">{trade.exchange}</TableCell>
                      <TableCell>
                        <Badge variant={trade.direction.includes('long') || trade.direction === 'buy' ? 'default' : 'destructive'} className="uppercase text-[10px]">
                          {trade.direction.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="tabular-nums">{trade.positionSize}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{trade.entryPrice}</div>
                        {trade.exitPrice && <div className="text-muted-foreground">{trade.exitPrice}</div>}
                      </TableCell>
                      <TableCell>
                        {(() => {
                          const lev = trade.leverage ?? 1;
                          const color = lev <= 1 ? "text-muted-foreground" : lev <= 5 ? "text-emerald-500" : lev <= 20 ? "text-amber-500" : "text-red-500";
                          return <span className={`font-medium ${color}`}>{lev}x</span>;
                        })()}
                      </TableCell>
                      <TableCell>
                        {trade.realizedPnl != null ? (
                          <span className={`font-medium ${trade.realizedPnl >= 0 ? "text-green-500" : "text-red-500"}`}>
                            ${trade.realizedPnl.toFixed(2)}
                          </span>
                        ) : "-"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">${trade.fees.toFixed(2)}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-12 text-muted-foreground">
                      {t("trades.noResults")}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 && (
            <div className="p-4 border-t border-border">
              <Pagination>
                <PaginationContent>
                  <PaginationItem>
                    <Button variant="ghost" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                      {t("trades.previous")}
                    </Button>
                  </PaginationItem>
                  <PaginationItem className="px-4 text-sm text-muted-foreground">
                    {page} / {totalPages}
                  </PaginationItem>
                  <PaginationItem>
                    <Button variant="ghost" size="sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
                      {t("trades.next")}
                    </Button>
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
