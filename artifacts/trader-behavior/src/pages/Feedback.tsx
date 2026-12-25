import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FeedbackForm, KINDS, type Kind } from "@/components/Feedback";
import { useToast } from "@/hooks/use-toast";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { contactEmail } from "@/lib/runtime-config";
import { say } from "@/lib/say";

interface Message { id: number; kind: Kind; message: string; page: string | null; status: "new" | "open" | "done"; reply: string | null; repliedAt: string | null; createdAt: string }
const STATUS = { new: "Sent", open: "We are looking at it", done: "Done" } as const;

/** Writing to TraderBoard, and the answers. */
export default function Feedback() {
  const { lang } = useI18n();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery<Message[]>({ queryKey: ["feedback", "mine"], queryFn: () => getJson("/api/feedback") });
  const day = new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { day: "numeric", month: "short", year: "numeric" });

  const answers = data?.filter(m => m.reply).length ?? 0;
  useEffect(() => {
    if (!answers) return;
    fetch("/api/feedback/seen", { method: "POST" }).then(() => qc.invalidateQueries({ queryKey: ["feedback", "count"] })).catch(() => {});
  }, [answers, qc]);

  const remove = async (id: number) => {
    const r = await fetch(`/api/feedback/${id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) toast({ title: say("The message was not deleted. Please try again."), variant: "destructive" });
    void qc.invalidateQueries({ queryKey: ["feedback"] });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-20">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{say("Feedback")}</h1>
        <p className="mt-1 text-muted-foreground">{say("Ideas, problems, questions: everything helps us make TraderBoard better.")}</p>
      </div>
      <section className="rounded-xl border border-border bg-card p-5"><FeedbackForm /></section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{say("Your messages and our answers")}</h2>
        {isLoading && <Skeleton className="h-24 rounded-xl" />}
        {isError && <div className="flex items-center gap-3 text-sm"><span>{say("Your messages could not be loaded.")}</span><Button size="sm" variant="outline" onClick={() => refetch()}>{say("Try again")}</Button></div>}
        {data?.length === 0 && <p className="text-sm text-muted-foreground">{say("Nothing yet. What you send appears here.")}</p>}
        {data?.map(m => (
          <article key={m.id} className="space-y-3 rounded-xl border border-border bg-card p-4">
            <header className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">{say(KINDS[m.kind]?.label ?? m.kind)}</span>
              <span>{day.format(new Date(m.createdAt))}</span>
              <span className="rounded-full border border-border px-2 py-0.5">{say(STATUS[m.status] ?? m.status)}</span>
              <button type="button" onClick={() => remove(m.id)} title={say("Delete this message")} aria-label={say("Delete this message")} className="ms-auto rounded p-1 hover:bg-muted hover:text-foreground"><Trash2 className="h-3.5 w-3.5" /></button>
            </header>
            <p dir="auto" className="whitespace-pre-wrap break-words text-sm">{m.message}</p>
            {m.reply && (
              <div className="rounded-lg border-s-4 border-primary bg-primary/5 p-3">
                <p className="text-xs font-semibold text-primary">{say("TraderBoard answered")}{m.repliedAt ? ` · ${day.format(new Date(m.repliedAt))}` : ""}</p>
                <p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-sm">{m.reply}</p>
              </div>
            )}
          </article>
        ))}
      </section>
      {contactEmail && <p className="text-sm text-muted-foreground">{say("You can also write to")} <a href={`mailto:${contactEmail}`} className="text-primary hover:underline"><bdi dir="ltr">{contactEmail}</bdi></a></p>}
    </div>
  );
}
