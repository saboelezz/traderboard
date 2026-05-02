import { useState, useEffect } from "react";
import { useParams, Link } from "wouter";
import { format, parseISO } from "date-fns";
import { ArrowLeft, Plus, X, BrainCircuit, BookOpen, Layers } from "lucide-react";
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
  getGetTbaDayDetailQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

const journalSchema = z.object({
  emotionalState: z.enum(["focused", "distracted", "confident", "anxious", "neutral"]).nullable().optional(),
  sleepQuality: z.enum(["good", "average", "poor"]).nullable().optional(),
  planFollowed: z.boolean().nullable().optional(),
  notes: z.string().nullable().optional(),
  marketContext: z.string().nullable().optional(),
});

const EMOTIONAL_STATES = [
  { value: "focused", label: "Focused", color: "border-cyan-500/50 bg-cyan-500/10 text-cyan-400 hover:border-cyan-500" },
  { value: "confident", label: "Confident", color: "border-green-500/50 bg-green-500/10 text-green-400 hover:border-green-500" },
  { value: "neutral", label: "Neutral", color: "border-border bg-muted/20 text-muted-foreground hover:border-foreground/30" },
  { value: "distracted", label: "Distracted", color: "border-amber-500/50 bg-amber-500/10 text-amber-400 hover:border-amber-500" },
  { value: "anxious", label: "Anxious", color: "border-rose-500/50 bg-rose-500/10 text-rose-400 hover:border-rose-500" },
] as const;

const SLEEP_STATES = [
  { value: "good", label: "Good", color: "border-cyan-500/50 bg-cyan-500/10 text-cyan-400" },
  { value: "average", label: "Average", color: "border-amber-500/50 bg-amber-500/10 text-amber-400" },
  { value: "poor", label: "Poor", color: "border-rose-500/50 bg-rose-500/10 text-rose-400" },
] as const;

function behaviorScoreDisplay(score: number | null | undefined) {
  if (score == null) return null;
  const color = score >= 75 ? "text-cyan-400 border-cyan-500/40 bg-cyan-500/10"
    : score >= 55 ? "text-amber-400 border-amber-500/40 bg-amber-500/10"
    : "text-rose-400 border-rose-500/40 bg-rose-500/10";
  return { score, color };
}

export default function DayView() {
  const { date } = useParams<{ date: string }>();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [newTagVal, setNewTagVal] = useState<{ [key: number]: string }>({});

  const { data: dayDetail, isLoading: isLoadingDetail } = useGetTbaDayDetail(date!, {
    query: { enabled: !!date, queryKey: getGetTbaDayDetailQueryKey(date!) },
  });
  const { data: journal, isLoading: isLoadingJournal } = useGetTbaJournal(date!, {
    query: { enabled: !!date, queryKey: getGetTbaJournalQueryKey(date!) },
  });

  const upsertJournal = useUpsertTbaJournal();
  const addTag = useAddTbaTradeTag();
  const removeTag = useRemoveTbaTradeTag();

  const form = useForm<z.infer<typeof journalSchema>>({
    resolver: zodResolver(journalSchema),
    defaultValues: { emotionalState: null, sleepQuality: null, planFollowed: false, notes: "", marketContext: "" },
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

  const watchedState = form.watch("emotionalState");
  const watchedSleep = form.watch("sleepQuality");
  const watchedPlan = form.watch("planFollowed");

  const saveJournal = () => {
    const data = form.getValues();
    upsertJournal.mutate({ date: date!, data }, {
      onSuccess: () => {
        toast({ title: "Journal saved" });
        queryClient.invalidateQueries({ queryKey: getGetTbaJournalQueryKey(date!) });
        queryClient.invalidateQueries({ queryKey: getGetTbaDayDetailQueryKey(date!) });
      },
      onError: () => toast({ title: "Error", description: "Failed to save journal.", variant: "destructive" }),
    });
  };

  const handleAddTag = (tradeId: number) => {
    const tag = newTagVal[tradeId];
    if (!tag?.trim()) return;
    addTag.mutate({ id: tradeId, data: { tag: tag.trim() } }, {
      onSuccess: () => {
        setNewTagVal(prev => ({ ...prev, [tradeId]: "" }));
        queryClient.invalidateQueries({ queryKey: getGetTbaDayDetailQueryKey(date!) });
      },
      onError: () => toast({ title: "Error", description: "Failed to add tag.", variant: "destructive" }),
    });
  };

  const handleRemoveTag = (tradeId: number, tag: string) => {
    removeTag.mutate({ id: tradeId, tag }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetTbaDayDetailQueryKey(date!) }),
    });
  };

  if (!date) return null;

  const displayDate = format(parseISO(date), "EEEE, MMMM d, yyyy");
  const summary = dayDetail?.summary;
  const scoreDisplay = behaviorScoreDisplay(summary?.behaviorScore);

  return (
    <div className="space-y-8 pb-20 max-w-4xl mx-auto">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/">
            <Button variant="outline" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight">{displayDate}</h1>
            {summary && (
              <p className="text-sm text-muted-foreground">
                {summary.tradeCount} trades · {summary.winCount}W {summary.lossCount}L
              </p>
            )}
          </div>
        </div>
        {scoreDisplay && (
          <div className={`px-4 py-2 rounded-xl border text-2xl font-bold ${scoreDisplay.color}`}>
            {scoreDisplay.score}
            <span className="text-sm font-normal ml-1 opacity-70">/ 100</span>
          </div>
        )}
      </div>

      {/* 1. AI COACHING REVIEW — primary, first */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <BrainCircuit className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-primary">AI Coaching Review</h2>
        </div>

        {isLoadingDetail ? (
          <Skeleton className="h-32 w-full" />
        ) : dayDetail?.aiReview ? (
          <div className="bg-primary/5 border border-primary/20 rounded-xl p-6 space-y-3">
            <p className="text-sm leading-loose text-foreground/90">{dayDetail.aiReview}</p>
            <p className="text-xs text-muted-foreground italic">For educational purposes only — not financial advice.</p>
          </div>
        ) : (
          <div className="bg-muted/10 border border-border rounded-xl p-6 text-center space-y-2">
            <p className="text-sm text-muted-foreground">
              {summary && summary.tradeCount > 0
                ? "Tag your trades below to unlock a personalized behavioral coaching review."
                : "No trades recorded on this day. Add trades to receive AI coaching insights."}
            </p>
          </div>
        )}
      </section>

      {/* 2. JOURNAL — second, notebook-style */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Daily Journal</h2>
        </div>

        {isLoadingJournal ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <div className="bg-card border border-border rounded-xl p-6 space-y-6">
            {/* Emotional state — visual picker */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                How did you feel going in?
              </label>
              <div className="flex flex-wrap gap-2">
                {EMOTIONAL_STATES.map(state => (
                  <button
                    key={state.value}
                    type="button"
                    onClick={() => form.setValue("emotionalState", watchedState === state.value ? null : state.value)}
                    className={`px-3 py-1.5 rounded-lg border text-sm font-medium transition-all ${state.color} ${
                      watchedState === state.value ? "ring-1 ring-current" : "opacity-60 hover:opacity-100"
                    }`}
                  >
                    {state.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sleep quality */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Sleep quality
              </label>
              <div className="flex gap-2">
                {SLEEP_STATES.map(state => (
                  <button
                    key={state.value}
                    type="button"
                    onClick={() => form.setValue("sleepQuality", watchedSleep === state.value ? null : state.value)}
                    className={`px-3 py-1.5 rounded-lg border text-sm font-medium transition-all ${state.color} ${
                      watchedSleep === state.value ? "ring-1 ring-current" : "opacity-60 hover:opacity-100"
                    }`}
                  >
                    {state.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Plan followed */}
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Followed trading plan
              </label>
              <button
                type="button"
                onClick={() => form.setValue("planFollowed", !watchedPlan)}
                className={`px-4 py-1.5 rounded-lg border text-sm font-semibold transition-all ${
                  watchedPlan
                    ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-400 ring-1 ring-cyan-500/40"
                    : "border-border bg-muted/10 text-muted-foreground hover:border-foreground/20"
                }`}
              >
                {watchedPlan ? "Yes" : "No"}
              </button>
            </div>

            {/* Market context */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Market context
              </label>
              <Input
                {...form.register("marketContext")}
                placeholder="e.g. FOMC day, choppy open, strong trend..."
                className="bg-background/50"
              />
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Notes
              </label>
              <Textarea
                {...form.register("notes")}
                placeholder="What happened today? What would you do differently? What went well?"
                className="min-h-[120px] bg-background/50 resize-none leading-relaxed"
              />
            </div>

            <Button
              onClick={saveJournal}
              disabled={upsertJournal.isPending}
              className="w-full"
            >
              {upsertJournal.isPending ? "Saving…" : "Save Journal"}
            </Button>
          </div>
        )}
      </section>

      {/* 3. TRADE EVIDENCE — supporting context, not the hero */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Trade Evidence</h2>
          <span className="text-xs text-muted-foreground ml-auto">Tag each trade to improve coaching accuracy</span>
        </div>

        {isLoadingDetail ? (
          <Skeleton className="h-40 w-full" />
        ) : dayDetail?.trades && dayDetail.trades.length > 0 ? (
          <div className="space-y-2">
            {dayDetail.trades.map(trade => (
              <div
                key={trade.id}
                className="bg-card border border-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <div className="flex items-center gap-3 min-w-0 shrink-0">
                  <div className="space-y-0.5">
                    <p className="font-semibold text-sm">{trade.symbol}</p>
                    <Badge
                      variant={trade.direction.includes("long") || trade.direction === "buy" ? "default" : "destructive"}
                      className="uppercase text-[9px] px-1.5"
                    >
                      {trade.direction.replace("_", " ")}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground space-y-0.5">
                    <p>Entry: {trade.entryPrice}</p>
                    {trade.exitPrice && <p>Exit: {trade.exitPrice}</p>}
                  </div>
                  {trade.realizedPnl != null && (
                    <p className={`text-sm font-bold ml-2 ${trade.realizedPnl >= 0 ? "text-cyan-400" : "text-rose-400"}`}>
                      {trade.realizedPnl >= 0 ? "+" : ""}${trade.realizedPnl.toFixed(2)}
                    </p>
                  )}
                </div>

                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {trade.tags?.map(tag => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-secondary text-secondary-foreground border border-border"
                      >
                        {tag}
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(trade.id, tag)}
                          className="text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </span>
                    ))}
                    <div className="flex items-center gap-1">
                      <Input
                        placeholder="+ tag"
                        className="h-7 text-xs px-2 w-24 bg-background/50"
                        value={newTagVal[trade.id] || ""}
                        onChange={e => setNewTagVal(prev => ({ ...prev, [trade.id]: e.target.value }))}
                        onKeyDown={e => {
                          if (e.key === "Enter") { e.preventDefault(); handleAddTag(trade.id); }
                        }}
                      />
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleAddTag(trade.id)}>
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-muted/10 border border-border rounded-xl p-8 text-center">
            <p className="text-sm text-muted-foreground">No trades recorded on this day.</p>
          </div>
        )}
      </section>
    </div>
  );
}
