import { useState } from "react";
import { useGetTbaBehavior, GetTbaBehaviorPeriod } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertCircle, Target, TrendingDown, TrendingUp, Zap } from "lucide-react";

export default function Behavior() {
  const [period, setPeriod] = useState<GetTbaBehaviorPeriod>("month");
  
  const { data: behaviorData, isLoading } = useGetTbaBehavior({ period });

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-col md:flex-row justify-between md:items-end gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Behavior Analytics</h1>
          <p className="text-muted-foreground">Deep dive into your psychological and strategic trading patterns.</p>
        </div>
        
        <Tabs value={period} onValueChange={(v) => setPeriod(v as GetTbaBehaviorPeriod)}>
          <TabsList>
            <TabsTrigger value="week">Week</TabsTrigger>
            <TabsTrigger value="month">Month</TabsTrigger>
            <TabsTrigger value="quarter">Quarter</TabsTrigger>
            <TabsTrigger value="all">All Time</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {isLoading ? (
        <div className="space-y-6">
          <Skeleton className="h-48 w-full" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
          </div>
        </div>
      ) : behaviorData ? (
        <>
          <Card className="bg-card border-border overflow-hidden relative">
            <div className="absolute inset-0 opacity-5 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 50% 50%, var(--primary) 1px, transparent 1px)', backgroundSize: '20px 20px' }}></div>
            <CardContent className="p-8 md:p-12 flex flex-col md:flex-row items-center justify-between gap-8 relative z-10">
              <div className="space-y-2 text-center md:text-left">
                <h2 className="text-2xl font-semibold tracking-tight">Overall Behavior Score</h2>
                <p className="text-muted-foreground max-w-md">Based on risk management, consistency, and identified psychological patterns during this period.</p>
              </div>
              <div className="relative flex items-center justify-center">
                <div className={`w-32 h-32 md:w-40 md:h-40 rounded-full flex items-center justify-center border-8 ${
                  behaviorData.overallScore >= 80 ? 'border-green-500 text-green-500' :
                  behaviorData.overallScore >= 50 ? 'border-yellow-500 text-yellow-500' : 'border-red-500 text-red-500'
                }`}>
                  <span className="text-4xl md:text-5xl font-bold">{behaviorData.overallScore}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <MetricCard title="Win Rate" value={`${behaviorData.metrics.winRate.toFixed(1)}%`} />
            <MetricCard title="Profit Factor" value={behaviorData.metrics.profitFactor.toFixed(2)} />
            <MetricCard title="Expectancy" value={`$${behaviorData.metrics.expectancy.toFixed(2)}`} />
            <MetricCard title="Avg Winner" value={`$${behaviorData.metrics.avgWinner.toFixed(2)}`} className="text-green-500" />
            <MetricCard title="Avg Loser" value={`$${behaviorData.metrics.avgLoser.toFixed(2)}`} className="text-red-500" />
            <MetricCard title="Trades / Day" value={behaviorData.metrics.tradesPerDay.toFixed(1)} />
            <MetricCard title="Revenge Trade Rate" value={`${behaviorData.metrics.revengeTradeRate.toFixed(1)}%`} />
            <MetricCard title="Overtrading Score" value={behaviorData.metrics.overtradingScore.toFixed(0)} />
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Behavioral Patterns</CardTitle>
                <CardDescription>Detected patterns in your trading</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {behaviorData.patterns.length > 0 ? (
                  behaviorData.patterns.map(pattern => (
                    <div key={pattern.id} className="flex items-start justify-between gap-4 p-3 rounded-lg border border-border bg-muted/20">
                      <div>
                        <p className="font-medium text-sm flex items-center gap-2">
                          {pattern.severity === 'critical' && <AlertCircle className="h-4 w-4 text-destructive" />}
                          {pattern.severity === 'warning' && <AlertCircle className="h-4 w-4 text-yellow-500" />}
                          {pattern.severity === 'positive' && <TrendingUp className="h-4 w-4 text-green-500" />}
                          {pattern.label}
                        </p>
                      </div>
                      <Badge variant={
                        pattern.severity === 'critical' ? 'destructive' :
                        pattern.severity === 'warning' ? 'outline' : 'secondary'
                      }>
                        {pattern.value}
                      </Badge>
                    </div>
                  ))
                ) : (
                  <p className="text-muted-foreground text-sm text-center py-4">No specific patterns detected in this period.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Performance by Tag</CardTitle>
                <CardDescription>Impact of identified states & strategies</CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tag</TableHead>
                      <TableHead>Trades</TableHead>
                      <TableHead>Win Rate</TableHead>
                      <TableHead>Avg PnL</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {behaviorData.tagStats.length > 0 ? (
                      behaviorData.tagStats.map(stat => (
                        <TableRow key={stat.tag}>
                          <TableCell className="font-medium"><Badge variant="secondary">{stat.tag}</Badge></TableCell>
                          <TableCell>{stat.tradeCount}</TableCell>
                          <TableCell>{stat.winRate.toFixed(0)}%</TableCell>
                          <TableCell className={stat.avgPnl >= 0 ? "text-green-500" : "text-red-500"}>
                            ${stat.avgPnl.toFixed(2)}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center py-6 text-muted-foreground">No tagged trades found</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>

          <div className="flex gap-4 items-center justify-center">
            {behaviorData.bestPerformingHour != null && (
              <Badge variant="outline" className="px-4 py-2 border-green-500/30 bg-green-500/10 text-green-500 gap-2">
                <Zap className="h-4 w-4" />
                Best Hour: {formatHour(behaviorData.bestPerformingHour)}
              </Badge>
            )}
            {behaviorData.worstPerformingHour != null && (
              <Badge variant="outline" className="px-4 py-2 border-red-500/30 bg-red-500/10 text-red-500 gap-2">
                <TrendingDown className="h-4 w-4" />
                Worst Hour: {formatHour(behaviorData.worstPerformingHour)}
              </Badge>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

function MetricCard({ title, value, className = "" }: { title: string, value: string | number, className?: string }) {
  return (
    <Card>
      <CardContent className="p-4 flex flex-col justify-center h-full">
        <p className="text-sm font-medium text-muted-foreground mb-1">{title}</p>
        <p className={`text-2xl font-bold tracking-tight ${className}`}>{value}</p>
      </CardContent>
    </Card>
  );
}

function formatHour(hour: number) {
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const h = hour % 12 || 12;
  return `${h}:00 ${ampm}`;
}
