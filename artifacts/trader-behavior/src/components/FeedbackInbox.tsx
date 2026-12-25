import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { KINDS, type Kind } from "@/components/Feedback";
import { useToast } from "@/hooks/use-toast";
import { getJson } from "@/lib/get-json";
import { say, when } from "@/lib/say";
import { cn } from "@/lib/utils";

type Status = "new" | "open" | "done";
interface Item { id: number; userId: string; kind: Kind; message: string; page: string | null; status: Status; reply: string | null; replySeenAt: string | null; createdAt: string; from: { name: string | null; email: string | null } | null }
const NAMES: Record<Status, string> = { new: "New", open: "In progress", done: "Done" };

function Entry({ m }: { m: Item }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [reply, setReply] = useState(m.reply ?? "");
  const [busy, setBusy] = useState(false);
  const save = async (change: { status?: Status; reply?: string }) => {
    setBusy(true);
    const r = await fetch(`/api/admin/feedback/${m.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(change) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) { toast({ title: say("Not saved. Please try again."), variant: "destructive" }); return; }
    void qc.invalidateQueries({ queryKey: ["feedback"] });
  };
  const changed = reply.trim() !== (m.reply ?? "");
  return (
    <article className="space-y-3 rounded-lg border border-border p-3">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">{say(KINDS[m.kind]?.label ?? m.kind)}</span>
        <span>{when(m.createdAt, { dateStyle: "medium", timeStyle: "short" })}</span>
        <span>{m.from?.name}{m.from?.email ? <> <a href={`mailto:${m.from.email}`} className="text-primary hover:underline"><bdi dir="ltr">{m.from.email}</bdi></a></> : !m.from && <bdi dir="ltr">{m.userId}</bdi>}</span>
        {m.page && <span>{say("From page")} <bdi dir="ltr">{m.page}</bdi></span>}
        <span className="ms-auto flex gap-1">
          {(Object.keys(NAMES) as Status[]).map(s => (
            <button key={s} type="button" disabled={busy} aria-pressed={m.status === s} onClick={() => save({ status: s })}
              className={cn("rounded-full border px-2 py-0.5", m.status === s ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted")}>{say(NAMES[s])}</button>
          ))}
        </span>
      </header>
      <p dir="auto" className="whitespace-pre-wrap break-words text-sm">{m.message}</p>
      <div className="flex items-end gap-2">
        <Textarea dir="auto" value={reply} onChange={e => setReply(e.target.value)} rows={2} maxLength={3000} aria-label={say("Your answer")} placeholder={say("Your answer. The customer sees it on their Feedback page.")} />
        <Button size="sm" disabled={busy || !changed} onClick={() => save({ reply: reply.trim(), ...(m.status === "new" && reply.trim() ? { status: "done" as const } : {}) })}>{m.reply ? say("Save answer") : say("Send answer")}</Button>
      </div>
      {m.reply && !changed && <p className="text-xs text-muted-foreground">{m.replySeenAt ? say("The customer has seen this answer.") : say("The customer has not seen this answer yet.")}</p>}
    </article>
  );
}

/** Admin page: what customers wrote, with an answer box. The server checks that the reader is an admin. */
export function FeedbackInbox() {
  const [show, setShow] = useState<Status | "all">("all");
  const { data, isError } = useQuery<{ totals: Partial<Record<Status, number>>; items: Item[] }>({
    queryKey: ["feedback", "inbox", show], queryFn: () => getJson(`/api/admin/feedback${show === "all" ? "" : `?status=${show}`}`), refetchInterval: 60_000, placeholderData: before => before,
  });
  const total = Object.values(data?.totals ?? {}).reduce((a, b) => a + (b ?? 0), 0);
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{say("Customer comments")}</h2>
        <div className="flex gap-1 text-xs">
          {(["all", "new", "open", "done"] as const).map(s => (
            <button key={s} type="button" aria-pressed={show === s} onClick={() => setShow(s)} className={cn("rounded-full px-3 py-1.5", show === s ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
              {s === "all" ? say("All") : say(NAMES[s])} <bdi dir="ltr" className="tabular-nums opacity-80">{s === "all" ? total : data?.totals[s] ?? 0}</bdi>
            </button>
          ))}
        </div>
      </div>
      {isError && <p className="text-sm text-destructive">{say("The comments could not be loaded.")}</p>}
      {data?.items.length === 0 && <p className="text-sm text-muted-foreground">{say("No comments here yet.")}</p>}
      {data?.items.map(m => <Entry key={`${m.id}-${m.reply ?? ""}`} m={m} />)}
      {data?.items.length === 100 && <p className="text-xs text-muted-foreground">{say("The newest 100 are shown.")}</p>}
    </section>
  );
}
