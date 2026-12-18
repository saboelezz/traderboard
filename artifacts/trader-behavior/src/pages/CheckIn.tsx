import type { ReactNode } from "react";
import { Link } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { useAlertTemplate, useAlertText, type AlertKey } from "@/lib/alerts-text";
import { useReviewText, type ReviewKey } from "@/lib/review-text";
import { cn } from "@/lib/utils";

/** What GET/POST /api/check-in answers (api-server/src/routes/alerts.ts). */
interface Compared { key: string; days: number; avgNet: number; otherDays: number; otherAvgNet: number }
type PatternFact =
  | { kind: "weekday"; weekday: number; days: number; avgNet: number; otherAvgNet: number }
  | { kind: "behaviour"; id: string; trades: number; net: number };
interface CheckInData {
  date: string; mood: string | null; sleep: string | null;
  insight: { mood: Compared | null; sleep: Compared | null; notedDays: number };
  patterns: PatternFact[];
}

const MOODS = ["focused", "confident", "neutral", "distracted", "anxious"];
const SLEEPS = ["good", "average", "poor"];
const KEY = ["check-in"];

const money = (n: number) =>
  `${n < 0 ? "-" : n > 0 ? "+" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const Ltr = ({ value }: { value: number }) => (
  <bdi dir="ltr" className={cn("tabular-nums font-medium", value > 0 ? "text-green-600 dark:text-green-400" : value < 0 ? "text-red-600 dark:text-red-400" : "")}>{money(value)}</bdi>
);

/** A sentence whose {blanks} are page elements, so numbers keep their own direction in Arabic. */
function Fill({ template, parts }: { template: string; parts: Record<string, ReactNode> }) {
  return <>{template.split(/\{(\w+)\}/).map((piece, i) => (i % 2 ? <span key={i}>{parts[piece]}</span> : piece))}</>;
}

function Choice({ label, options, value, onPick, busy }: { label: string; options: string[]; value: string | null; onPick: (v: string) => void; busy: boolean }) {
  const { t } = useI18n();
  return (
    <fieldset className="space-y-2">
      <legend className="font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(o => (
          <Button key={o} type="button" variant={value === o ? "default" : "outline"} aria-pressed={value === o} disabled={busy} onClick={() => onPick(o)}>
            {t(`dayview.${o}`)}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

function Comparison({ c, tooFewShown, template }: { c: Compared | null; tooFewShown: boolean; template: AlertKey }) {
  const ax = useAlertText();
  const raw = useAlertTemplate();
  if (!c) return tooFewShown ? <p className="text-sm text-muted-foreground">{ax("ciTooFew")}</p> : null;
  const worse = c.avgNet < c.otherAvgNet;
  return (
    <div className={cn("space-y-1 rounded-lg border p-3 text-sm", worse ? "border-amber-500/40 bg-amber-500/5" : "border-border")}>
      <p><Fill template={raw(template)} parts={{ n: <bdi dir="ltr">{c.days}</bdi>, a: <Ltr value={c.avgNet} />, b: <Ltr value={c.otherAvgNet} /> }} /></p>
      <p className={cn("font-medium", worse ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>{ax(worse ? "ciWorse" : "ciNotWorse")}</p>
    </div>
  );
}

export default function CheckIn() {
  const ax = useAlertText();
  const raw = useAlertTemplate();
  const rx = useReviewText();
  const { lang } = useI18n();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<CheckInData>({ queryKey: KEY, queryFn: () => getJson("/api/check-in") });
  const save = useMutation({
    mutationFn: async (change: { mood?: string; sleep?: string }) => {
      const r = await fetch("/api/check-in", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(change) });
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as CheckInData;
    },
    onSuccess: d => { qc.setQueryData(KEY, d); qc.invalidateQueries({ queryKey: ["review"] }); qc.invalidateQueries({ queryKey: ["guide"] }); },
    onError: () => toast({ title: ax("ciSaveFailed"), variant: "destructive" }),
  });
  const weekday = (w: number) => new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { weekday: "long" }).format(new Date(2023, 0, 1 + w));

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{ax("ciTitle")}</h1>
        <p className="text-muted-foreground">{ax("ciSubtitle")}</p>
      </div>

      {isLoading || !data ? <Skeleton className="h-48" /> : (
        <>
          <Card>
            <CardContent className="space-y-5 p-5">
              <Choice label={ax("ciMood")} options={MOODS} value={data.mood} busy={save.isPending} onPick={mood => save.mutate({ mood })} />
              <Comparison c={data.insight.mood} tooFewShown={!!data.mood} template="ciDays" />
              <Choice label={ax("ciSleep")} options={SLEEPS} value={data.sleep} busy={save.isPending} onPick={sleep => save.mutate({ sleep })} />
              <Comparison c={data.insight.sleep} tooFewShown={!!data.sleep} template="ciSleepDays" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-5">
              <h2 className="font-semibold">{ax("ciToday")}</h2>
              {data.patterns.length === 0 ? <p className="text-sm text-muted-foreground">{ax("ciNothing")}</p> : (
                <ul className="space-y-2 text-sm">
                  {data.patterns.map((f, i) => (
                    <li key={i} className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
                      {f.kind === "weekday"
                        ? <Fill template={raw("ciWeekday")} parts={{ weekday: weekday(f.weekday), avg: <Ltr value={f.avgNet} />, n: <bdi dir="ltr">{f.days}</bdi>, other: <Ltr value={f.otherAvgNet} /> }} />
                        : <Fill template={raw("ciBehaviour")} parts={{ name: rx(f.id as ReviewKey), net: <Ltr value={f.net} />, n: <bdi dir="ltr">{f.trades}</bdi> }} />}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link href={`/day/${data.date}`}>{ax("ciNote")}</Link></Button>
            <Button asChild variant="outline"><Link href="/review">{ax("ciReview")}</Link></Button>
          </div>
          <p className="text-xs text-muted-foreground">{ax("ciDisclaimer")}</p>
        </>
      )}
    </div>
  );
}
