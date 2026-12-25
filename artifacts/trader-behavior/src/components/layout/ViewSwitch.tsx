import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useSearch } from "wouter";
import { Feather, SlidersHorizontal } from "lucide-react";
import { useGuide } from "@/components/Guide";
import { Button } from "@/components/ui/button";
import { inExample } from "@/lib/example";
import { getJson } from "@/lib/get-json";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";
import { fullOnly, showView, useView, VIEWS, type View } from "@/lib/view";

/** Lite or Advanced (lib/view.ts): the switch, and how the choice reaches the account. */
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

/** The view to show, null while the account is asked. Nobody chose yet: a customer without trades starts in Lite, one who has them keeps everything. */
export function useSavedView(): View | null {
  const view = useView(), set = useSetView(), guide = useGuide();
  const { data, isError } = useQuery<Saved>({ queryKey: KEY, queryFn: () => getJson("/api/settings"), staleTime: Infinity, enabled: !inExample });
  const saved = data?.view, first: View | null = data && !saved && guide.data ? (guide.data.trades ? "advanced" : "lite") : null;
  useEffect(() => { if (saved) showView(saved); else if (first) set(first); }, [saved, first]); // eslint-disable-line react-hooks/exhaustive-deps
  return view ?? (isError || guide.isError ? "advanced" : null);
}

const nameOf = (v: View) => (v === "lite" ? say("Lite") : say("Advanced"));
const about = (v: View) => (v === "lite" ? say("The main things, in plain words") : say("Every page, number and filter"));

/** `menu`: in the side menu, which is dark in both themes. */
export function ViewSwitch({ menu, className }: { menu?: boolean; className?: string }) {
  const view = useView(), set = useSetView();
  return (
    <div className={cn("seg", menu && "seg-menu w-full", className)} role="group" aria-label={say("How much to show")}>
      {VIEWS.map(v => <button key={v} type="button" aria-pressed={view === v} title={about(v)} onClick={() => set(v)} className={cn("px-3.5 py-1.5 text-[13px] font-semibold", !menu && "text-muted-foreground")}>{nameOf(v)}</button>)}
    </div>
  );
}

/** The switch in the narrow menu: one button, to the other view. */
export function ViewButton() {
  const view = useView(), set = useSetView(), other: View = view === "lite" ? "advanced" : "lite", Icon = view === "lite" ? Feather : SlidersHorizontal;
  const label = say("{now} is on. Switch to {other}", { now: nameOf(view ?? "advanced"), other: nameOf(other) });
  return <button type="button" onClick={() => set(other)} title={label} aria-label={label} className="flex w-full items-center justify-center rounded-md px-2 py-1.5 text-sidebar-foreground/85 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"><Icon aria-hidden className="h-4 w-4" /></button>;
}

/** In Lite, above a page that only Advanced has in its menu. */
export function FullPageNote() {
  const view = useView(), set = useSetView(), [path] = useLocation(), search = useSearch();
  if (view !== "lite" || !fullOnly(path, search)) return null;
  return (
    <div role="status" className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-2.5 text-sm">
      <SlidersHorizontal aria-hidden className="h-4 w-4 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 basis-56">{say("This page is part of Advanced, where you see every detail.")}</p>
      <Button size="sm" variant="outline" onClick={() => set("advanced")}>{say("Switch to Advanced")}</Button>
    </div>
  );
}
