import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { getJson } from "@/lib/get-json";
import { say, when } from "@/lib/say";

interface Person { id: string; since: string; name: string | null; email: string | null }
interface List { places: number; inside: number; waiting: number; people: Person[] }
interface Welcome { told: boolean; email: string | null; subject: string; text: string }
const KEY = ["waiting-list"];

/** Admin page: who signed up and waits for a place. The server checks that the reader is an admin. */
export function WaitingList() {
  const qc = useQueryClient(), { toast } = useToast();
  const { data, isError } = useQuery<List>({ queryKey: KEY, queryFn: () => getJson("/api/invites/list"), refetchInterval: 60_000 });
  const [busy, setBusy] = useState(""), [untold, setUntold] = useState<(Welcome & { who: string })[]>([]);
  const letIn = async (p: Person) => {
    setBusy(p.id);
    const r = await fetch("/api/invites/let-in", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: p.id }) }).catch(() => null);
    setBusy("");
    if (!r?.ok) toast({ title: say("That did not work. Please try again."), variant: "destructive" });
    else {
      const w: Welcome = await r.json(), who = p.name ?? p.email ?? p.id;
      if (w.told) toast({ title: say("{who} is in, and our email is on its way.", { who }) });
      else setUntold(before => [...before, { ...w, who }]);
    }
    void qc.invalidateQueries({ queryKey: KEY });
  };
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{say("Waiting list")} {data && <bdi dir="ltr" className="tabular-nums text-muted-foreground">{data.waiting}</bdi>}</h2>
        {data && <p className="text-sm text-muted-foreground">{say("{a} of {b} places taken", { a: data.inside, b: data.places })}</p>}
      </div>
      {isError && <p className="text-sm text-destructive">{say("The list could not be loaded.")}</p>}
      {untold.map(w => (
        <p key={w.who} role="status" className="flex flex-wrap items-center gap-3 rounded-lg bg-muted px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">{say("{who} is in. The site has no mailbox yet, so please tell them yourself.", { who: w.who })}</span>
          {w.email && <Button asChild size="sm"><a href={`mailto:${w.email}?subject=${encodeURIComponent(w.subject)}&body=${encodeURIComponent(w.text)}`}>{say("Write the email")}</a></Button>}
        </p>
      ))}
      {data?.people.length === 0 && <p className="text-sm text-muted-foreground">{say("Nobody is waiting right now.")}</p>}
      <ul className="divide-y divide-border">
        {data?.people.map(p => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
            <span className="min-w-0 flex-1 basis-60"><span className="font-semibold">{p.name}</span> <bdi dir="ltr" className="break-all text-muted-foreground">{p.email ?? p.id}</bdi></span>
            <span className="text-muted-foreground">{when(p.since, { dateStyle: "medium" })}</span>
            <Button size="sm" disabled={busy === p.id} onClick={() => letIn(p)}>{say("Let in")}</Button>
          </li>
        ))}
      </ul>
      {data?.people.length === 100 && <p className="text-xs text-muted-foreground">{say("The first 100 are shown.")}</p>}
    </section>
  );
}
