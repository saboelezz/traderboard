import { useState } from "react";
import { Link } from "wouter";
import { format, addMonths, subMonths, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight, AlertCircle, TrendingUp, TrendingDown, Target, Zap } from "lucide-react";
import { useGetTbaCalendar, useGetTbaBehaviorInsights } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

export default function Dashboard() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const monthStr = format(currentDate, "yyyy-MM");

  const { data: calendarData, isLoading: isLoadingCalendar } = useGetTbaCalendar({ month: monthStr });
  const { data: insightsData, isLoading: isLoadingInsights } = useGetTbaBehaviorInsights({ period: "month" });

  const nextMonth = () => setCurrentDate(d => addMonths(d, 1));
  const prevMonth = () => setCurrentDate(d => subMonths(d, 1));

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

  const summary = calendarData?.monthSummary;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">Your trading performance and behavior analysis.</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-card border border-border rounded-lg p-1">
            <Button variant="ghost" size="icon" onClick={prevMonth} data-testid="btn-prev-month">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="w-32 text-center font-medium" data-testid="text-current-month">
              {format(currentDate, "MMMM yyyy")}
            </span>
            <Button variant="ghost" size="icon" onClick={nextMonth} data-testid="btn-next-month">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {isLoadingCalendar ? (
        <Skeleton className="h-24 w-full" />
      ) : summary ? (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          <Card>
            <CardContent className="p-4 flex flex-col items-center justify-center text-center h-full">
              <p className="text-sm font-medium text-muted-foreground mb-1">Net PnL</p>
              <p className={`text-xl font-bold ${summary.totalNetPnl >= 0 ? "text-green-500" : "text-red-500"}`} data-testid="text-summary-pnl">
                ${summary.totalNetPnl.toFixed(2)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex flex-col items-center justify-center text-center h-full">
              <p className="text-sm font-medium text-muted-foreground mb-1">Win Rate</p>
              <p className="text-xl font-bold" data-testid="text-summary-winrate">{summary.winRate.toFixed(1)}%</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex flex-col items-center justify-center text-center h-full">
              <p className="text-sm font-medium text-muted-foreground mb-1">Total Trades</p>
              <p className="text-xl font-bold" data-testid="text-summary-trades">{summary.totalTrades}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex flex-col items-center justify-center text-center h-full">
              <p className="text-sm font-medium text-muted-foreground mb-1">Trading Days</p>
              <p className="text-xl font-bold" data-testid="text-summary-days">{summary.tradingDays}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex flex-col items-center justify-center text-center h-full">
              <p className="text-sm font-medium text-muted-foreground mb-1">Best Day</p>
              <p className="text-xl font-bold text-green-500" data-testid="text-summary-bestday">${summary.bestDay.toFixed(2)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex flex-col items-center justify-center text-center h-full">
              <p className="text-sm font-medium text-muted-foreground mb-1">Worst Day</p>
              <p className="text-xl font-bold text-red-500" data-testid="text-summary-worstday">${summary.worstDay.toFixed(2)}</p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-xl font-semibold tracking-tight">Calendar</h2>
          
          <div className="grid grid-cols-7 gap-2">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => (
              <div key={day} className="text-center text-sm font-medium text-muted-foreground py-2">
                {day}
              </div>
            ))}
            
            {Array.from({ length: monthStart.getDay() }).map((_, i) => (
              <div key={`empty-${i}`} className="h-24 sm:h-32 rounded-lg bg-muted/20 border border-transparent" />
            ))}

            {daysInMonth.map(day => {
              const dateStr = format(day, "yyyy-MM-dd");
              const dayData = calendarData?.days.find(d => d.date === dateStr);
              
              return (
                <Link key={dateStr} href={`/day/${dateStr}`}>
                  <div 
                    className="h-24 sm:h-32 rounded-lg border border-border bg-card p-2 hover:border-primary/50 hover:bg-muted/50 transition-colors cursor-pointer relative flex flex-col group"
                    data-testid={`calendar-day-${dateStr}`}
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors">
                        {format(day, "d")}
                      </span>
                      {dayData && dayData.tradeCount > 0 && (
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4">
                          {dayData.tradeCount}
                        </Badge>
                      )}
                    </div>
                    
                    {dayData && (
                      <div className="flex flex-col gap-1 flex-1">
                        <div className={`text-sm font-bold ${dayData.netPnl >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                          ${Math.abs(dayData.netPnl).toFixed(0)}
                        </div>
                        
                        <div className="flex-1" />
                        
                        <div className="flex flex-wrap gap-1 mt-auto">
                          {dayData.behaviorScore !== undefined && dayData.behaviorScore !== null && (
                            <div 
                              className={`w-2 h-2 rounded-full ${
                                dayData.behaviorScore >= 80 ? 'bg-green-500' : 
                                dayData.behaviorScore >= 50 ? 'bg-yellow-500' : 'bg-red-500'
                              }`}
                              title={`Behavior Score: ${dayData.behaviorScore}`}
                            />
                          )}
                          {dayData.topTags?.slice(0, 1).map(tag => (
                            <span key={tag} className="text-[9px] bg-secondary text-secondary-foreground px-1 rounded truncate max-w-full">
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-xl font-semibold tracking-tight">Insights</h2>
          
          <div className="space-y-4">
            {isLoadingInsights ? (
              <div className="space-y-4">
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
            ) : insightsData?.insights?.length ? (
              insightsData.insights.map(insight => (
                <Card key={insight.id} className="overflow-hidden">
                  <div className={`h-1 w-full ${
                    insight.severity === 'critical' ? 'bg-destructive' : 
                    insight.severity === 'warning' ? 'bg-yellow-500' : 
                    insight.severity === 'positive' ? 'bg-green-500' : 'bg-blue-500'
                  }`} />
                  <CardHeader className="pb-2 pt-4">
                    <CardTitle className="text-base flex items-center gap-2">
                      {insight.category === 'pattern' && <Target className="h-4 w-4" />}
                      {insight.category === 'warning' && <AlertCircle className="h-4 w-4" />}
                      {insight.category === 'positive' && <TrendingUp className="h-4 w-4" />}
                      {insight.category === 'opportunity' && <Zap className="h-4 w-4" />}
                      {insight.title}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pb-4 text-sm text-muted-foreground">
                    <p className="mb-2">{insight.description}</p>
                    {insight.dataPoint && (
                      <div className="inline-block bg-secondary text-secondary-foreground px-2 py-1 rounded text-xs font-medium mb-2">
                        {insight.dataPoint}
                      </div>
                    )}
                    {insight.action && (
                      <p className="text-xs font-medium text-foreground mt-2 border-t border-border pt-2">
                        Recommendation: {insight.action}
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))
            ) : (
              <Card>
                <CardContent className="p-6 text-center text-muted-foreground">
                  No insights generated yet.
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
