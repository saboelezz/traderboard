import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleHelp, Lightbulb, MessageSquare, ThumbsUp, TriangleAlert, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { inExample } from "@/lib/example";
import { getJson } from "@/lib/get-json";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

export type Kind = "idea" | "problem" | "question" | "praise";
export const KINDS: Record<Kind, { icon: LucideIcon; label: string; ask: string }> = {
  idea: { icon: Lightbulb, label: "Idea", ask: "What would you like TraderBoard to do?" },
  problem: { icon: TriangleAlert, label: "Problem", ask: "What went wrong, and what were you doing?" },
  question: { icon: CircleHelp, label: "Question", ask: "What would you like to know?" },
  praise: { icon: ThumbsUp, label: "Something I like", ask: "What works well for you?" },
};
const MAX = 3000;

/** Writing to us. `page` is where the customer was, so we know what they mean. */
export function FeedbackForm({ page, onSent }: { page?: string; onSent?: () => void }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<Kind>("idea");
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent" | "failed" | "often">("idle");

  const send = async () => {
    setState("busy");
    try {
      const r = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, message: text.trim(), page: page ?? null }) });
      if (!r.ok) { setState(r.status === 429 ? "often" : "failed"); return; }
      setText("");
      setState("sent");
      void qc.invalidateQueries({ queryKey: ["feedback"] });
      onSent?.();
    } catch { setState("failed"); }
  };

  if (state === "sent") {
    return (
      <div role="status" className="space-y-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm">
        <p className="font-semibold">{say("Thank you. We got your message.")}</p>
        <p className="text-muted-foreground">{say("If we answer, you will see it on the Feedback page.")}</p>
        <Button size="sm" variant="outline" onClick={() => setState("idle")}>{say("Write another")}</Button>
      </div>
    );
  }
  return (
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void send(); }}>
      <div role="radiogroup" aria-label={say("What is it about?")} className="flex flex-wrap gap-2">
        {(Object.keys(KINDS) as Kind[]).map(k => {
          const { icon: Icon, label } = KINDS[k];
          return (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
              className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors", kind === k ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted")}>
              <Icon className="h-3.5 w-3.5" aria-hidden />{say(label)}
            </button>
          );
        })}
      </div>
      <Textarea value={text} onChange={e => setText(e.target.value)} maxLength={MAX} rows={5} aria-label={say(KINDS[kind].ask)} placeholder={say(KINDS[kind].ask)} />
      {(state === "failed" || state === "often") && <p role="alert" className="text-sm text-destructive">{state === "often" ? say("You have sent many messages. Please try again in an hour.") : say("Your message was not sent. Please try again.")}</p>}
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{say("Only the TraderBoard team reads this. Never write a password or an exchange key here.")}</p>
        <Button type="submit" disabled={state === "busy" || text.trim().length < 3}>{state === "busy" ? say("Sending…") : say("Send")}</Button>
      </div>
    </form>
  );
}

/** In the top bar of every page: write to us, a dot for an unread answer, and new comments for admins. */
export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [location, go] = useLocation();
  const { data } = useQuery<{ unread: number; waiting: number }>({ queryKey: ["feedback", "count"], queryFn: () => getJson("/api/feedback/count"), refetchInterval: 300_000, enabled: !inExample, retry: false });
  if (inExample) return null;
  const look = "flex h-8 max-md:h-10 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors";
  return (
    <>
      {!!data?.waiting && <Link href="/admin" className={cn(look, "bg-primary/10 text-primary hover:bg-primary/20")}><span aria-hidden className="md:hidden">{data.waiting}</span><span className="max-md:sr-only">{say(data.waiting === 1 ? "1 new comment" : "{n} new comments", { n: data.waiting })}</span></Link>}
      {data?.unread ? (
        <button type="button" onClick={() => go("/feedback")} className={cn(look, "bg-primary/10 text-primary hover:bg-primary/20")}><MessageSquare className="h-3.5 w-3.5 max-md:h-4 max-md:w-4" aria-hidden /><span className="max-md:sr-only">{say("We answered you")}</span></button>
      ) : (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><button type="button" className={cn(look, "text-muted-foreground hover:bg-muted hover:text-foreground")}><MessageSquare className="h-3.5 w-3.5 max-md:h-4 max-md:w-4" aria-hidden /><span className="max-md:sr-only">{say("Feedback")}</span></button></DialogTrigger>
          <DialogContent closeLabel={say("Close")}>
            <DialogHeader>
              <DialogTitle>{say("Tell us what you think")}</DialogTitle>
              <DialogDescription>{say("Ideas, problems, questions: everything helps us make TraderBoard better.")}</DialogDescription>
            </DialogHeader>
            <FeedbackForm page={location} />
            <Link href="/feedback" onClick={() => setOpen(false)} className="text-sm text-primary hover:underline">{say("Your messages and our answers")}</Link>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
