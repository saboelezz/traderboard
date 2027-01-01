import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Bell as BellIcon, CalendarCheck, CircleHelp, Clock, Compass, Download, MessageSquare, Settings2, Unplug, X, Zap, type LucideIcon } from "lucide-react";
import { Tint } from "@/components/Amount";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { dayText, exchangeName, gapList, type CoverItem } from "@/lib/coverage";
import { signedAmt } from "@/lib/currency";
import { inExample } from "@/lib/example";
import { getJson } from "@/lib/get-json";
import { ago, say, spanText } from "@/lib/say";
import { cn } from "@/lib/utils";

/** What the customer should know, in the top bar of every page. Data: GET /api/notifications (api-python/traderboard/notifications.py). */
type Value = string | number | { money: number } | { hours: number } | { day: string };
interface Text { t: string; v?: Record<string, Value> }
export type NoteKind = "connection" | "gaps" | "plan" | "long_open" | "liquidation" | "new_trades" | "review" | "reply" | "import";
interface Note { id: string; kind: NoteKind; tone: "bad" | "warn" | "good" | "info"; title: Text; text: Text; href: string; at: string | null; read: boolean; gaps?: CoverItem[] }
export interface Notes { notes: Note[]; unread: number; kinds: NoteKind[]; off: NoteKind[] }
const KEY = ["notifications"];

export const useNotes = (ask = true) => useQuery<Notes>({ queryKey: KEY, queryFn: () => getJson("/api/notifications"), enabled: ask, staleTime: 30_000, refetchInterval: 60_000, retry: false });
/** The notes are a lot of work for the server, and the numbers of the page come first: true once those are there, or after three seconds. */
function useCalm() {
  const client = useQueryClient(), [calm, setCalm] = useState(false);
  useEffect(() => {
    const from = performance.now();
    const look = setInterval(() => {
      if (client.isFetching() > 0 && performance.now() - from < 3000) return;
      clearInterval(look); setCalm(true);
    }, 400);
    return () => clearInterval(look);
  }, [client]);
  return calm;
}
/** Marks notes as seen, puts them away, or switches kinds off. In the example account nothing is saved. */
export function useNoteChange() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (change: { read?: string[]; hide?: string[]; off?: NoteKind[] }) => {
      if (inExample) return;
      const r = await fetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(change) });
      if (!r.ok) throw new Error(String(r.status));
    },
    onMutate: change => client.setQueryData<Notes>(KEY, d => {
      if (!d) return d;
      const notes = d.notes.filter(n => !change.hide?.includes(n.id) && !change.off?.includes(n.kind)).map(n => (change.read?.includes(n.id) ? { ...n, read: true } : n));
      return { ...d, notes, off: change.off ?? d.off, unread: notes.filter(n => !n.read).length };
    }),
    onError: () => client.invalidateQueries({ queryKey: KEY }),
    onSuccess: (_, change) => { if (change.off) void client.invalidateQueries({ queryKey: KEY }); },
  });
}

const ICONS: Record<NoteKind, LucideIcon> = { connection: Unplug, gaps: CircleHelp, plan: Compass, long_open: Clock, liquidation: Zap, new_trades: Download, review: CalendarCheck, reply: MessageSquare, import: Download };
const TONES: Record<Note["tone"], string> = {
  bad: "bg-red-500/12 text-red-600 dark:text-red-400", warn: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  good: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400", info: "bg-primary/12 text-primary",
};

function written({ t, v }: Text): string {
  return say(t, v && Object.fromEntries(Object.entries(v).map(([k, x]) => [k,
    typeof x !== "object" ? (k === "exchange" ? exchangeName(String(x)) : x) : "money" in x ? signedAmt(x.money) : "hours" in x ? spanText(x.hours >= 48 ? Math.round(x.hours / 24) * 1440 : Math.round(x.hours) * 60 || 1) : dayText(x.day)])));
}

function Row({ n, fresh, onOpen, onHide }: { n: Note; fresh: boolean; onOpen: () => void; onHide: () => void }) {
  const Icon = ICONS[n.kind];
  return (
    <li className="group relative">
      <Link href={n.href} onClick={onOpen} className="flex gap-3 px-4 py-3 pe-10 transition-colors hover:bg-primary/8">
        <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full", TONES[n.tone])}><Icon aria-hidden className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-sm font-semibold">{written(n.title)}{fresh && <span aria-label={say("New")} className="h-2 w-2 shrink-0 rounded-full bg-primary" />}</span>
          {n.gaps && <span className="mt-0.5 block text-xs text-foreground">{gapList(n.gaps)}</span>}
          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground"><Tint text={written(n.text)} /></span>
          {n.at && <span className="mt-1 block text-[11px] text-muted-foreground">{ago(n.at)}</span>}
        </span>
      </Link>
      <button type="button" onClick={onHide} aria-label={say("Dismiss")} title={say("Dismiss")}
        className="absolute end-2.5 top-3 max-md:end-1 max-md:top-1.5 max-md:h-10 max-md:w-10 max-md:opacity-100 grid h-6 w-6 place-items-center rounded-full text-muted-foreground opacity-60 hover:bg-muted hover:text-foreground group-hover:opacity-100"><X className="h-3.5 w-3.5" /></button>
    </li>
  );
}

export function Bell() {
  const [open, setOpen] = useState(false);
  // What was new when the list was opened keeps its dot until it closes.
  const [fresh, setFresh] = useState<string[]>([]);
  const { data } = useNotes(useCalm()), change = useNoteChange();
  if (!data) return null;
  const { notes, unread } = data;
  const show = (now: boolean) => {
    setOpen(now);
    if (!now) return;
    const news = notes.filter(n => !n.read).map(n => n.id);
    setFresh(news);
    if (news.length) change.mutate({ read: news });
  };
  const label = unread ? say("Notifications, new: {n}", { n: unread }) : say("Notifications");
  return (
    <Popover open={open} onOpenChange={show}>
      <PopoverTrigger aria-label={label} title={label} className="relative grid h-8 w-8 max-md:h-10 max-md:w-10 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[state=open]:bg-muted data-[state=open]:text-foreground">
        <BellIcon aria-hidden className="h-4 w-4" />
        {unread > 0 && <span aria-hidden className="absolute -end-0.5 -top-0.5 max-md:end-0.5 max-md:top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground">{unread > 9 ? "9+" : unread}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[26rem] overflow-hidden rounded-2xl p-0">
        <div className="flex items-center gap-3 border-b border-border px-4 py-2.5">
          <h2 className="text-sm font-bold">{say("Notifications")}</h2>
          {notes.length > 0 && <button type="button" onClick={() => change.mutate({ hide: notes.map(n => n.id) })} className="ms-auto text-xs font-medium text-primary hover:underline">{say("Dismiss all")}</button>}
          {!inExample && <Link href="/settings#notifications" onClick={() => setOpen(false)} aria-label={say("Choose your notifications")} title={say("Choose your notifications")} className={cn("text-muted-foreground hover:text-foreground", !notes.length && "ms-auto")}><Settings2 className="h-4 w-4" /></Link>}
        </div>
        {notes.length ? (
          <ul className="max-h-[min(70vh,34rem)] max-md:max-h-none divide-y divide-border overflow-y-auto">
            {notes.map(n => <Row key={n.id} n={n} fresh={fresh.includes(n.id)} onOpen={() => setOpen(false)} onHide={() => change.mutate({ hide: [n.id] })} />)}
          </ul>
        ) : (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">{say("Nothing new. We tell you here when something about your account needs you.")}</p>
        )}
      </PopoverContent>
    </Popover>
  );
}
