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
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";

export default function Trades() {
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
        <h1 className="text-3xl font-bold tracking-tight">Trades Ledger</h1>
        <p className="text-muted-foreground">View and filter your complete trading history.</p>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-4 items-end md:items-center">
          <div className="flex-1 w-full space-y-1.5">
            <label className="text-sm font-medium">Asset</label>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Search asset (e.g. BTC)" 
                className="pl-9"
                value={asset}
                onChange={(e) => {
                  setAsset(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
          
          <div className="w-full md:w-48 space-y-1.5">
            <label className="text-sm font-medium">Exchange</label>
            <Select value={exchange} onValueChange={(v) => { setExchange(v); setPage(1); }}>
              <SelectTrigger>
                <SelectValue placeholder="All Exchanges" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Exchanges</SelectItem>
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
                  <TableHead>Date</TableHead>
                  <TableHead>Symbol</TableHead>
                  <TableHead>Exchange</TableHead>
                  <TableHead>Direction</TableHead>
                  <TableHead>Size</TableHead>
                  <TableHead>Entry / Exit</TableHead>
                  <TableHead>PnL</TableHead>
                  <TableHead>Fees</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={8} className="py-4"><Skeleton className="h-6 w-full" /></TableCell>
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
                      <TableCell>{trade.positionSize}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{trade.entryPrice}</div>
                        {trade.exitPrice && <div className="text-muted-foreground">{trade.exitPrice}</div>}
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
                    <TableCell colSpan={8} className="text-center py-12 text-muted-foreground">
                      No trades found matching your filters.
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
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page === 1}
                    >
                      Previous
                    </Button>
                  </PaginationItem>
                  <PaginationItem className="px-4 text-sm text-muted-foreground">
                    Page {page} of {totalPages}
                  </PaginationItem>
                  <PaginationItem>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                    >
                      Next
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
