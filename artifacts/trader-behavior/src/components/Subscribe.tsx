import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { MailOpen, type LucideIcon } from "lucide-react";
import { Fill } from "@/components/Fill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isEmail } from "@/lib/email";
import { useI18n } from "@/lib/i18n";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

export const post = (path: string, body: object) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
export const Address = ({ children }: { children: string }) => <bdi dir="ltr" className="inline-block max-w-full break-words font-semibold">{children}</bdi>;
/** What just happened, read out at once by a screen reader. */
export const Note = ({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) => (
  <div role="status" tabIndex={-1} ref={el => el?.focus()} className="space-y-3 rounded-xl border border-primary/40 bg-primary/5 p-5 outline-none">
    <p className="flex items-center gap-2 text-lg font-semibold"><Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />{title}</p>
    {children}
  </div>
);

/**
 * Where someone leaves an address for the newsletter: on its own page, and `quiet` at the end of the open pages (Front.tsx). `mine` is the
 * address we know already, `above` stands over the form until it is sent.
 *
 * Visits to the open pages are counted and recorded (CountVisits.tsx). "rr-block" leaves out all that is in here: an address is for us alone.
 */
export default function Subscribe({ quiet, mine = "", above }: { quiet?: boolean; mine?: string; above?: ReactNode }) {
  const { lang } = useI18n(), id = useId(), field = useRef<HTMLInputElement>(null), trap = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"idle" | "busy" | "sent" | "often" | "failed">("idle"), [wrong, setWrong] = useState(false);
  const [typed, setTyped] = useState<string>(), email = (typed ?? mine).trim();

  const look = (bad: boolean) => { setWrong(bad); if (bad) field.current?.focus(); return !bad; };
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!look(!isEmail(email))) return;
    setState("busy");
    const r = await post("/api/newsletter", { email, lang, website: trap.current?.value });
    if (r?.ok) { setState("sent"); return; }
    const bad = (await r?.json().catch(() => null))?.why === "email";
    setState(bad ? "idle" : r?.status === 429 ? "often" : "failed");
    look(bad);
  };

  return (
    <div className="rr-block space-y-6">
      {state === "sent" ? (
        <Note icon={MailOpen} title={say("One more step")}>
          <p><Fill text={say("We sent an email to {email}")} parts={{ email: <Address>{email}</Address> }} /></p>
          <p>{say("Open the link in it, and you’re in.")}</p>
          <p className="text-sm text-muted-foreground">{say("If an email from us is missing, please look in the spam folder too.")}</p>
          <Button variant="outline" className={cn("min-h-11", quiet && "btn-clear")} onClick={() => setState("idle")}>{say("Use another address")}</Button>
        </Note>
      ) : <>
        {above}
        <form noValidate onSubmit={send} className={cn("relative space-y-3", !quiet && "rounded-xl border border-border bg-card p-4 sm:p-5")}>
          <label htmlFor={id} className="block font-semibold">{quiet ? say("Not ready yet? Get our news by email.") : say("Email address")}</label>
          <div className="flex gap-3 max-sm:flex-col">
            <Input id={id} ref={field} type="email" autoComplete="email" dir="ltr" maxLength={254} value={typed ?? mine} onChange={e => { setTyped(e.target.value); setWrong(false); }} placeholder="name@example.com" aria-invalid={wrong} aria-describedby={`${id}-problem ${id}-use`} className="h-11 bg-background aria-[invalid=true]:border-destructive rtl:text-right" />
            <Button type="submit" variant={quiet ? "outline" : "default"} disabled={state === "busy"} className={cn("min-h-11 shrink-0 px-10", quiet && "btn-clear")}>{state === "busy" ? say("Sending…") : say("Subscribe")}</Button>
          </div>
          <p id={`${id}-problem`} role="alert" className="text-sm text-destructive empty:hidden">
            {wrong ? say("Please check your email address.") : state === "often" ? say("Too many tries. Please try again later.") : state === "failed" && say("That did not work. Please try again.")}
          </p>
          <p id={`${id}-use`} className="text-sm text-muted-foreground">{say("We use your email only for this newsletter. You can leave at any time: just answer one of our emails.")}</p>
          {/* Nobody sees this box. Robots fill in every one, and the server refuses what comes with it. */}
          <div aria-hidden className="sr-only"><input ref={trap} name="website" tabIndex={-1} autoComplete="off" /></div>
        </form>
      </>}
    </div>
  );
}
