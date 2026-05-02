import { useState, useEffect } from "react";
import { useParams, Link } from "wouter";
import { format, parseISO } from "date-fns";
import { ArrowLeft, Plus, X, BrainCircuit } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { 
  useGetTbaDayDetail, 
  useGetTbaJournal, 
  useUpsertTbaJournal, 
  useAddTbaTradeTag, 
  useRemoveTbaTradeTag,
  getGetTbaJournalQueryKey,
  getGetTbaDayDetailQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

const journalSchema = z.object({
  emotionalState: z.enum(["focused", "distracted", "confident", "anxious", "neutral"]).nullable().optional(),
  sleepQuality: z.enum(["good", "average", "poor"]).nullable().optional(),
  planFollowed: z.boolean().nullable().optional(),
  notes: z.string().nullable().optional(),
  marketContext: z.string().nullable().optional(),
});

export default function DayView() {
  const { date } = useParams<{ date: string }>();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [newTagVal, setNewTagVal] = useState<{ [key: number]: string }>({});

  const { data: dayDetail, isLoading: isLoadingDetail } = useGetTbaDayDetail(date!, { 
    query: { enabled: !!date, queryKey: getGetTbaDayDetailQueryKey(date!) } 
  });

  const { data: journal, isLoading: isLoadingJournal } = useGetTbaJournal(date!, { 
    query: { enabled: !!date, queryKey: getGetTbaJournalQueryKey(date!) } 
  });

  const upsertJournal = useUpsertTbaJournal();
  const addTag = useAddTbaTradeTag();
  const removeTag = useRemoveTbaTradeTag();

  const form = useForm<z.infer<typeof journalSchema>>({
    resolver: zodResolver(journalSchema),
    defaultValues: {
      emotionalState: null,
      sleepQuality: null,
      planFollowed: false,
      notes: "",
      marketContext: "",
    }
  });

  useEffect(() => {
    if (journal) {
      form.reset({
        emotionalState: journal.emotionalState || null,
        sleepQuality: journal.sleepQuality || null,
        planFollowed: journal.planFollowed || false,
        notes: journal.notes || "",
        marketContext: journal.marketContext || "",
      });
    }
  }, [journal, form]);

  const onJournalSubmit = (data: z.infer<typeof journalSchema>) => {
    upsertJournal.mutate(
      { date: date!, data },
      {
        onSuccess: () => {
          toast({ title: "Journal updated", description: "Your journal entry has been saved." });
          queryClient.invalidateQueries({ queryKey: getGetTbaJournalQueryKey(date!) });
          queryClient.invalidateQueries({ queryKey: getGetTbaDayDetailQueryKey(date!) });
        },
        onError: () => {
          toast({ title: "Error", description: "Failed to update journal.", variant: "destructive" });
        }
      }
    );
  };

  const handleAddTag = (tradeId: number) => {
    const tag = newTagVal[tradeId];
    if (!tag || !tag.trim()) return;

    addTag.mutate(
      { id: tradeId, data: { tag: tag.trim() } },
      {
        onSuccess: () => {
          setNewTagVal(prev => ({ ...prev, [tradeId]: "" }));
          queryClient.invalidateQueries({ queryKey: getGetTbaDayDetailQueryKey(date!) });
        },
        onError: () => {
          toast({ title: "Error", description: "Failed to add tag.", variant: "destructive" });
        }
      }
    );
  };

  const handleRemoveTag = (tradeId: number, tag: string) => {
    removeTag.mutate(
      { id: tradeId, tag },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetTbaDayDetailQueryKey(date!) });
        }
      }
    );
  };

  if (!date) return null;

  const displayDate = date ? format(parseISO(date), "MMMM d, yyyy") : "";
  const summary = dayDetail?.summary;

  return (
    <div className="space-y-6 pb-20">
      <div className="flex items-center gap-4">
        <Link href="/">
          <Button variant="outline" size="icon" data-testid="btn-back">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{displayDate}</h1>
        </div>
      </div>

      {isLoadingDetail ? (
        <Skeleton className="h-24 w-full" />
      ) : summary ? (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Card>
            <CardContent className="p-4 flex flex-col items-center justify-center text-center h-full">
              <p className="text-sm font-medium text-muted-foreground mb-1">Net PnL</p>
              <p className={`text-xl font-bold ${summary.netPnl >= 0 ? "text-green-500" : "text-red-500"}`}>
                ${summary.netPnl.toFixed(2)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex flex-col items-center justify-center text-center h-full">
              <p className="text-sm font-medium text-muted-foreground mb-1">Fees</p>
              <p className="text-xl font-bold text-muted-foreground">${summary.fees.toFixed(2)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex flex-col items-center justify-center text-center h-full">
              <p className="text-sm font-medium text-muted-foreground mb-1">Trades</p>
              <p className="text-xl font-bold">{summary.tradeCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex flex-col items-center justify-center text-center h-full">
              <p className="text-sm font-medium text-muted-foreground mb-1">Win/Loss</p>
              <p className="text-xl font-bold text-muted-foreground">{summary.winCount} / {summary.lossCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex flex-col items-center justify-center text-center h-full">
              <p className="text-sm font-medium text-muted-foreground mb-1">Behavior Score</p>
              <p className="text-xl font-bold">{summary.behaviorScore ?? "N/A"}</p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Trades</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Symbol</TableHead>
                    <TableHead>Dir</TableHead>
                    <TableHead>Entry / Exit</TableHead>
                    <TableHead>Size</TableHead>
                    <TableHead>PnL</TableHead>
                    <TableHead className="w-[200px]">Tags</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoadingDetail ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8"><Skeleton className="h-4 w-32 mx-auto"/></TableCell>
                    </TableRow>
                  ) : dayDetail?.trades && dayDetail.trades.length > 0 ? (
                    dayDetail.trades.map((trade) => (
                      <TableRow key={trade.id}>
                        <TableCell className="font-medium">{trade.symbol}</TableCell>
                        <TableCell>
                          <Badge variant={trade.direction.includes('long') || trade.direction === 'buy' ? 'default' : 'destructive'} className="uppercase text-[10px]">
                            {trade.direction.replace('_', ' ')}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div>{trade.entryPrice}</div>
                          {trade.exitPrice && <div className="text-muted-foreground">{trade.exitPrice}</div>}
                        </TableCell>
                        <TableCell>{trade.positionSize}</TableCell>
                        <TableCell>
                          {trade.realizedPnl != null ? (
                            <span className={trade.realizedPnl >= 0 ? "text-green-500 font-medium" : "text-red-500 font-medium"}>
                              ${trade.realizedPnl.toFixed(2)}
                            </span>
                          ) : "-"}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1 mb-2">
                            {trade.tags?.map(tag => (
                              <Badge key={tag} variant="secondary" className="text-[10px] py-0 pr-1 flex items-center gap-1">
                                {tag}
                                <Button 
                                  variant="ghost" 
                                  size="icon" 
                                  className="h-3 w-3 ml-1 hover:bg-transparent" 
                                  onClick={() => handleRemoveTag(trade.id, tag)}
                                >
                                  <X className="h-2 w-2" />
                                </Button>
                              </Badge>
                            ))}
                          </div>
                          <div className="flex items-center gap-1">
                            <Input 
                              placeholder="Add tag" 
                              className="h-6 text-xs px-2"
                              value={newTagVal[trade.id] || ""}
                              onChange={e => setNewTagVal(prev => ({ ...prev, [trade.id]: e.target.value }))}
                              onKeyDown={e => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddTag(trade.id);
                                }
                              }}
                            />
                            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => handleAddTag(trade.id)}>
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No trades on this day</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {dayDetail?.aiReview && (
            <Card className="bg-primary/5 border-primary/20">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2 text-primary">
                  <BrainCircuit className="h-5 w-5" />
                  AI Coaching Review
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed">{dayDetail.aiReview}</p>
                <p className="text-xs text-muted-foreground mt-4 italic">
                  Note: AI analysis is for educational purposes and is not financial advice.
                </p>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Journal</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoadingJournal ? (
                <div className="space-y-4">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              ) : (
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onJournalSubmit)} className="space-y-4">
                    
                    <FormField
                      control={form.control}
                      name="emotionalState"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Emotional State</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || undefined}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select state..." />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="focused">Focused</SelectItem>
                              <SelectItem value="confident">Confident</SelectItem>
                              <SelectItem value="neutral">Neutral</SelectItem>
                              <SelectItem value="distracted">Distracted</SelectItem>
                              <SelectItem value="anxious">Anxious</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="sleepQuality"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Sleep Quality</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || undefined}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select quality..." />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="good">Good</SelectItem>
                              <SelectItem value="average">Average</SelectItem>
                              <SelectItem value="poor">Poor</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="planFollowed"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                          <div className="space-y-0.5">
                            <FormLabel>Followed Trading Plan</FormLabel>
                          </div>
                          <FormControl>
                            <Switch
                              checked={field.value || false}
                              onCheckedChange={field.onChange}
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="marketContext"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Market Context</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. FOMC day, choppy conditions" {...field} value={field.value || ""} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="notes"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Notes</FormLabel>
                          <FormControl>
                            <Textarea placeholder="What went well? What could be improved?" className="min-h-[120px]" {...field} value={field.value || ""} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <Button type="submit" className="w-full" disabled={upsertJournal.isPending}>
                      {upsertJournal.isPending ? "Saving..." : "Save Journal"}
                    </Button>
                  </form>
                </Form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
