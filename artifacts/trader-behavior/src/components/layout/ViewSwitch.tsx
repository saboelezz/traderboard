import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useSearch } from "wouter";
import { Check, SlidersHorizontal } from "lucide-react";
import { LanguageMenu } from "@/components/Languages";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { inExample, leaveExample } from "@/lib/example";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { say } from "@/lib/say";
import { fullOnly, showView, useView, VIEWS, type View } from "@/lib/view";

/** Lite or Advanced (lib/view.ts): the first choice, the switch in Settings, and how the choice reaches the account. */
interface Saved { view: View | null }
const KEY = ["view"];

/** Shows a view at once and saves it to the account. */
export function useSetView() {
  const qc = useQueryClient();
  return (v: View) => {
    showView(v);
    if (inExample) return;
    // An answer still on its way would bring the old choice back.
    void qc.cancelQueries({ queryKey: KEY });
    qc.setQueryData<Saved>(KEY, { view: v });
    void fetch("/api/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ view: v }) }).catch(() => { /* this device keeps it */ });
  };
}

/** The view to show: null while the account is asked, "ask" when this customer, or this visitor of the example, has not chosen yet. */
export function useSavedView(): View | "ask" | null {
  const view = useView(), { data, isError } = useQuery<Saved>({ queryKey: KEY, queryFn: () => getJson("/api/settings"), staleTime: Infinity, enabled: !inExample }), saved = data?.view;
  useEffect(() => { if (saved) showView(saved); }, [saved]);
  // What this device remembers may be another customer's choice, so the account has the last word.
  if (data && !saved) return "ask";
  return view ?? (inExample ? "ask" : isError ? "advanced" : null);
}

const nameOf = (v: View) => (v === "lite" ? say("Lite") : say("Advanced"));
const about = (v: View) => (v === "lite" ? say("The main things, in plain words") : say("Every page, number and filter"));

/** For Settings, the only place to change the view after the first choice. */
export function ViewSwitch() {
  const view = useView(), set = useSetView();
  return (
    <div className="seg" role="group" aria-label={say("How much to show")}>
      {VIEWS.map(v => <button key={v} type="button" aria-pressed={view === v} title={about(v)} onClick={() => set(v)} className="px-3.5 py-1.5 text-[13px] font-semibold text-muted-foreground">{nameOf(v)}</button>)}
    </div>
  );
}

const POINTS: Record<View, string[]> = {
  lite: ["Six pages, easy to read", "One big number and one simple chart", "One habit to work on"],
  advanced: ["Every page, from the calendar to the reports", "Every fee, filter and detail of a trade", "Your habits, with the research behind them"],
};
/** A page of each view in a few shapes: one number and one line, or everything at once. */
const Sketch = ({ view }: { view: View }) => (
  <svg viewBox="0 0 240 104" aria-hidden className="w-full bg-muted">
    {view === "lite" ? (
      <g>
        <rect x="24" y="14" width="192" height="76" rx="8" className="fill-card stroke-border" />
        <rect x="40" y="27" width="74" height="15" rx="4" className="fill-primary" />
        <path d="M40 78 76 66 108 71 140 58 172 62 200 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="stroke-primary" />
      </g>
    ) : (
      <g>
        {[0, 1, 2, 3, 4].map(i => <g key={i}><rect x={12 + i * 44} y="10" width="40" height="22" rx="4" className="fill-card stroke-border" /><rect x={17 + i * 44} y="17" width="20" height="6" rx="2" className="fill-primary" /></g>)}
        <rect x="12" y="38" width="128" height="56" rx="5" className="fill-card stroke-border" />
        {Array.from({ length: 28 }, (_, i) => <rect key={i} x={18 + (i % 7) * 17} y={43 + Math.floor(i / 7) * 12} width="14" height="9" rx="2" className="fill-primary" opacity={0.12 + ((i * 5 + Math.floor(i / 7) * 3) % 7) * 0.11} />)}
        <rect x="146" y="38" width="82" height="56" rx="5" className="fill-card stroke-border" />
        {[0, 1, 2, 3, 4].map(i => <g key={i}><rect x="152" y={45 + i * 9.5} width="34" height="4" rx="2" className="fill-muted-foreground" opacity=".45" /><rect x={222 - (30 - i * 5)} y={45 + i * 9.5} width={30 - i * 5} height="4" rx="2" className="fill-primary" /></g>)}
      </g>
    )}
  </svg>
);
/** Before the first page: which view to start with. Asked once. */
export function ChooseView() {
  const set = useSetView(), { dir } = useI18n();
  // In braces: newer browsers answer scrollTo with a promise, which React would take for something to call when this closes.
  useEffect(() => { window.scrollTo({ top: 0 }); }, []);
  return (
    <main dir={dir} className="chess-bg flex min-h-[100dvh] flex-col items-center gap-7 bg-brand px-4 pb-10 pt-4 text-white">
      <header className="dark flex w-full max-w-3xl flex-wrap items-center justify-between gap-x-3 gap-y-2 text-white">
        <Logo size={34} className="text-brand-cream max-sm:text-[26px]!" />
        <nav className="flex items-center gap-1 sm:gap-3">
          <LanguageMenu />
          {inExample && <Button variant="outline" className="btn-clear min-h-11 px-4" onClick={() => leaveExample()}>{say("Leave the example")}</Button>}
        </nav>
      </header>
      <div className="mt-auto max-w-xl space-y-2 text-center">
        <h1 className="text-3xl font-bold">{say("How much do you want to see?")}</h1>
        <p className="text-balance text-white/85">{say("Both show the same numbers. You can change this in Settings whenever you like.")}</p>
      </div>
      <div className="mb-auto grid w-full max-w-3xl gap-5 sm:grid-cols-2">
        {VIEWS.map(v => (
          <button key={v} type="button" onClick={() => { set(v); window.scrollTo({ top: 0 }); }}
            className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card text-start text-foreground shadow-xl transition hover:-translate-y-0.5 hover:ring-4 hover:ring-white/25 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70">
            <Sketch view={v} />
            <span className="flex w-full flex-1 flex-col gap-4 p-5">
              <span><span className="block text-xl font-bold">{nameOf(v)}</span><span className="block text-sm text-muted-foreground">{about(v)}</span></span>
              <span className="flex-1 space-y-2 text-sm">{POINTS[v].map(x => <span key={x} className="flex items-start gap-2"><Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{say(x)}</span>)}</span>
              <span className="rounded-full bg-primary px-4 py-2 text-center text-sm font-semibold text-primary-foreground">{say("Start with {x}", { x: nameOf(v) })}</span>
            </span>
          </button>
        ))}
      </div>
    </main>
  );
}

/** In Lite, above a page that only Advanced has in its menu. */
export function FullPageNote() {
  const view = useView(), [path] = useLocation(), search = useSearch();
  if (view !== "lite" || !fullOnly(path, search)) return null;
  return (
    <div role="status" className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-2.5 text-sm">
      <SlidersHorizontal aria-hidden className="h-4 w-4 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 basis-56">{say("This page is part of Advanced, where you see every detail.")}</p>
      <Button asChild size="sm" variant="outline"><Link href="/settings">{say("Change it in Settings")}</Link></Button>
    </div>
  );
}
