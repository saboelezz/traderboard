import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, HeartPulse } from "lucide-react";
import { Amount } from "@/components/Amount";
import { Fill } from "@/components/Fill";
import { ShareBar } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useAlertTemplate, useAlertText } from "@/lib/alerts-text";
import { inExample } from "@/lib/example";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { useReviewText, type ReviewKey } from "@/lib/review-text";
import { say } from "@/lib/say";
import { isPhone } from "@/lib/cards";
import { useKept } from "@/lib/use-kept";
import { cn } from "@/lib/utils";

/**
 * The two questions before trading, at the top of the dashboard: how do you feel, and how did you sleep?
 * Answered, the box folds to one line that says how such days usually go, and opens again on a click.
 * The answers are kept in the day's note, so the Behavior page can compare them. The address /check-in opens it (phone alerts, the Behavior page).
 */

/** What GET/POST /api/check-in answers (api-python/traderboard/check_in.py). */
interface Compared { key: string; days: number; avgNet: number; otherDays: number; otherAvgNet: number }
type PatternFact =
  | { kind: "weekday"; weekday: number; days: number; avgNet: number; otherAvgNet: number }
  | { kind: "behaviour"; id: string; trades: number; net: number };
interface CheckInData {
  date: string; mood: string | null; sleep: string | null;
  insight: { mood: Compared | null; sleep: Compared | null; notedDays: number };
  patterns: PatternFact[];
}
interface Answers { mood?: string; sleep?: string }

const MOODS = ["focused", "confident", "neutral", "distracted", "anxious"], SLEEPS = ["good", "average", "poor"];
const KEY = ["check-in"], ADDRESS = "/api/check-in";
export const useCheckInAsked = () => new URLSearchParams(useSearch()).has("check-in");

/** The example account can't be changed, so a visitor's answers are only tried out, until the page is loaded again. */
let tried: Answers = {};
const read = (): Promise<CheckInData> => getJson(inExample ? `${ADDRESS}?${new URLSearchParams({ ...tried })}` : ADDRESS);
async function answer(change: Answers): Promise<CheckInData> {
  if (inExample) { tried = { ...tried, ...change }; return read(); }
  const r = await fetch(ADDRESS, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(change) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

const slept = (x: string) => (x === "good" ? say("Slept well") : x === "average" ? say("Slept so-so") : say("Slept poorly"));
const aDate = (x: unknown) => (typeof x === "string" ? x : null);
const FRAME = "rounded-xl border bg-card px-4";

export const useCheckInData = () => useQuery<CheckInData>({ queryKey: KEY, queryFn: read });

/** Today's answers, and how to give one. */
function useCheckIn() {
  const ax = useAlertText(), { toast } = useToast(), qc = useQueryClient();
  const { data, isPending } = useCheckInData();
  const save = useMutation({
    mutationFn: answer,
    onSuccess: d => { qc.setQueryData(KEY, d); if (!inExample) for (const k of ["review", "guide", "day", "behavior-deep"]) qc.invalidateQueries({ queryKey: [k] }); },
    onError: () => toast({ title: ax("ciSaveFailed"), variant: "destructive" }),
  });
  return { data, isPending, save };
}

/** How such days usually go, in one sentence: from the answer that makes the bigger difference. */
function Usual({ insight }: { insight: CheckInData["insight"] }) {
  const raw = useAlertTemplate();
  const usual = [insight.mood && { c: insight.mood, text: raw("ciDays") }, insight.sleep && { c: insight.sleep, text: raw("ciSleepDays") }].filter(x => !!x)
    .sort((a, b) => apart(b.c) - apart(a.c))[0];
  return usual ? <Fill text={usual.text} parts={{ n: <bdi dir="ltr">{usual.c.days}</bdi>, a: <Amount v={usual.c.avgNet} className="font-semibold" />, b: <Amount v={usual.c.otherAvgNet} className="font-semibold" /> }} />
    : <TooEarly n={insight.notedDays} />;
}

/** The same two questions one after the other, for a card of Lite (lite/LiteDashboard.tsx). */
export function QuickCheck() {
  const ax = useAlertText(), { t } = useI18n(), { data, save } = useCheckIn(), asked = useCheckInAsked(), [, go] = useLocation(), box = useRef<HTMLDivElement>(null), [again, setAgain] = useState(false), here = !!data;
  useEffect(() => {
    if (!asked || !here) return;
    go("/", { replace: true });
    box.current?.scrollIntoView({ block: "center" });
  }, [asked, here]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return null;
  const { mood, sleep, insight } = data;
  return (
    <div ref={box} aria-live="polite" className="text-[15px]">
      {!mood || again ? <Choice label={ax("ciMood")} options={MOODS} value={mood} busy={save.isPending} onPick={x => save.mutate({ mood: x }, { onSuccess: () => setAgain(false) })} />
        : !sleep ? <Choice label={ax("ciSleep")} options={SLEEPS} value={sleep} busy={save.isPending} onPick={x => save.mutate({ sleep: x })} />
        : <>
          <p className="font-semibold">{t(`dayview.${mood}`)} · {slept(sleep)} <button type="button" onClick={() => setAgain(true)} className="ms-2 text-sm font-semibold text-primary hover:underline">{say("Change")}</button></p>
          <p className="mt-1 text-sm text-muted-foreground"><Usual insight={insight} /></p>
        </>}
    </div>
  );
}

export default function CheckIn() {
  const ax = useAlertText(), { t } = useI18n();
  const asked = useCheckInAsked(), [, go] = useLocation(), box = useRef<HTMLElement>(null);
  const { data, isPending, save } = useCheckIn();
  // Before the answers the box is open, unless the customer likes it small (a phone and an example start that way, so the cards stand on the first screen); after them it is one line, unless it was opened today.
  const [small, setSmall] = useKept("tb_checkin_small", isPhone() || inExample, x => (typeof x === "boolean" ? x : null));
  const [opened, setOpened] = useKept<string | null>("tb_checkin_opened", null, aDate);

  const date = data?.date, done = !!data?.mood && !!data.sleep;
  const show = (open: boolean) => (done ? setOpened(open ? date! : null) : setSmall(!open));
  useEffect(() => {
    if (!asked || !date) return;
    show(true);
    go("/", { replace: true });
    box.current?.scrollIntoView({ block: "nearest" });
  }, [asked, date]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return isPending ? <Skeleton className="h-12 rounded-xl" /> : null;
  const { mood, sleep, insight, patterns } = data, pick = (change: Answers) => save.mutate(change);
  const said = [mood && t(`dayview.${mood}`), sleep && slept(sleep)].filter(Boolean).join(" · ");
  const sentence = <Usual insight={insight} />;

  if (!(done ? opened === date : !small)) return (
    <section ref={box} aria-label={say("Before you trade")} aria-live="polite" className={cn(FRAME, "flex flex-wrap items-center gap-x-4 gap-y-1 border-border py-2.5 text-sm")}>
      <span className="inline-flex items-center gap-2 font-semibold"><HeartPulse aria-hidden className="h-4 w-4 shrink-0 text-primary" />{said || say("Before you trade")}</span>
      <span className="min-w-0 flex-1 basis-64 text-muted-foreground max-md:order-last">{done ? sentence : !said ? say("How do you feel today, and how did you sleep?") : ax(mood ? "ciSleep" : "ciMood")}</span>
      <button type="button" aria-expanded={false} onClick={() => show(true)} className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline max-md:ms-auto">{!done ? say("Answer") : patterns.length ? say("Worth knowing today") : say("Details")}<ChevronDown aria-hidden className="h-4 w-4" /></button>
    </section>
  );
  return (
    <section ref={box} aria-label={say("Before you trade")} className={cn(FRAME, "space-y-3 border-primary/40 py-3 text-sm")}>
      <div className="flex items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-10 gap-y-3">
          <div className="max-w-52">
            <h2 className="flex items-center gap-2 font-semibold"><HeartPulse aria-hidden className="h-4 w-4 shrink-0 text-primary" />{say("Before you trade")}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{say("One tap each. Your answers are kept in today's note.")}</p>
          </div>
          <Choice label={ax("ciMood")} options={MOODS} value={mood} busy={save.isPending} onPick={x => pick({ mood: x })} />
          <Choice label={ax("ciSleep")} options={SLEEPS} value={sleep} busy={save.isPending} onPick={x => pick({ sleep: x })} />
        </div>
        <button type="button" aria-expanded aria-label={say("Minimize")} title={say("Minimize")} onClick={() => show(false)} className="-me-1 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><ChevronUp aria-hidden className="h-4 w-4" /></button>
      </div>
      {done ? <Details data={data} mood={t(`dayview.${mood}`)} /> : said && <p className="text-muted-foreground">{sentence}</p>}
    </section>
  );
}

const apart = (c: Compared) => Math.abs(c.avgNet - c.otherAvgNet);

const TooEarly = ({ n }: { n: number }) => <>{n ? say("[n|# day|# days] noted so far. After a few more like today, you will see how such days usually go for you.", { n }) : say("Saved. After a few more days like today, you will see how such days usually go for you.")}</>;

function Choice({ label, options, value, onPick, busy }: { label: string; options: string[]; value: string | null; onPick: (v: string) => void; busy: boolean }) {
  const { t } = useI18n();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map(o => <Button key={o} type="button" size="sm" variant={value === o ? "default" : "outline"} aria-pressed={value === o} disabled={busy} onClick={() => onPick(o)}>{t(`dayview.${o}`)}</Button>)}
      </div>
    </fieldset>
  );
}

/** Opened again after the answers: days like this beside the others, and what the trader's own last trades say about today. */
function Details({ data, mood }: { data: CheckInData; mood: string }) {
  const ax = useAlertText(), raw = useAlertTemplate(), rx = useReviewText(), { lang } = useI18n();
  const weekday = (w: number) => new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { weekday: "long" }).format(new Date(2023, 0, 1 + w));
  return (
    <div className="space-y-3 border-t border-border pt-3">
      <div className="grid gap-x-8 gap-y-4 md:grid-cols-3">
        {data.insight.mood || data.insight.sleep ? <><Side title={mood} c={data.insight.mood} /><Side title={slept(data.sleep!)} c={data.insight.sleep} /></>
          : <div className="min-w-0 md:col-span-2"><Side title={`${mood} · ${slept(data.sleep!)}`} c={null} /></div>}
        <div className="min-w-0">
          <h3 className="font-semibold">{say("Worth knowing today")}</h3>
          {!data.patterns.length ? <p className="mt-2 text-muted-foreground">{ax("ciNothing")}</p> : (
            <ul className="mt-2 space-y-2">
              {data.patterns.map((f, i) => (
                <li key={i}>
                  {f.kind === "weekday"
                    ? <Fill text={raw("ciWeekday")} parts={{ weekday: weekday(f.weekday), avg: <Amount v={f.avgNet} className="font-semibold" />, n: <bdi dir="ltr">{f.days}</bdi>, other: <Amount v={f.otherAvgNet} className="font-semibold" /> }} />
                    : <Fill text={raw("ciBehaviour")} parts={{ name: <Link href="/behavior?look=habits" className="font-semibold text-primary hover:underline">{rx(f.id as ReviewKey)}</Link>, net: <Amount v={-f.net} className="font-semibold" />, n: <bdi dir="ltr">{f.trades}</bdi> }} />}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <Link href={`/day/${data.date}`} className="font-medium text-primary hover:underline">{ax("ciNote")}</Link>
        <Link href="/review" className="font-medium text-primary hover:underline">{ax("ciReview")}</Link>
        <span>{ax("ciDisclaimer")}</span>
      </p>
    </div>
  );
}

/** The average day after this answer, beside the other days the trader noted. */
function Side({ title, c }: { title: ReactNode; c: Compared | null }) {
  const ax = useAlertText();
  if (!c) return <div className="min-w-0"><h3 className="font-semibold">{title}</h3><p className="mt-2 text-muted-foreground">{ax("ciTooFew")}</p></div>;
  const most = Math.max(Math.abs(c.avgNet), Math.abs(c.otherAvgNet)), days = (n: number) => say("[n|# day|# days]", { n });
  return (
    <div className="min-w-0">
      <h3 className="flex items-baseline justify-between gap-2 font-semibold">{title}<span className="text-xs font-normal text-muted-foreground">{say("Average day")}</span></h3>
      <div className="mt-2 space-y-2">
        <div><ShareBar name={say("Days like this")} note={days(c.days)} v={c.avgNet} most={most} value={<Amount v={c.avgNet} />} /></div>
        <div><ShareBar name={say("Your other noted days")} note={days(c.otherDays)} v={c.otherAvgNet} most={most} value={<Amount v={c.otherAvgNet} />} /></div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{apart(c) < most / 5 ? say("Days like this go about the same for you as others.") : c.avgNet > c.otherAvgNet ? say("Days like this usually go better for you than others.") : ax("ciWorse")}</p>
    </div>
  );
}
