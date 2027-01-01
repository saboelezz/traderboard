import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useUser } from "@clerk/react";
import { ArrowRight, Check, CreditCard, Handshake, KeyRound, LayoutDashboard, Lightbulb, MessageCircle, ShieldCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import { useNoCounting } from "@/components/CountVisits";
import { Fill } from "@/components/Fill";
import { PageHead } from "@/components/Panel";
import { PRICES } from "@/components/PlanCards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { linkTo } from "@/lib/address";
import { isEmail } from "@/lib/email";
import { inExample } from "@/lib/example";
import { useI18n } from "@/lib/i18n";
import { canWrite } from "@/lib/runtime-config";
import { say } from "@/lib/say";
import { TOPICS, type About } from "@/lib/topics";
import { cn } from "@/lib/utils";

/**
 * Writing to us without an account: a topic, a quick answer to it where there is one, and the message. It comes to our mailbox by email
 * (api-python/traderboard/contact.py), and no page ever says which one that is. Members write with the Feedback button instead.
 */
const ICONS: Record<About, LucideIcon> = { joining: KeyRound, uses: LayoutDashboard, privacy: ShieldCheck, plans: CreditCard, problem: TriangleAlert, idea: Lightbulb, together: Handshake, other: MessageCircle };

/** What many want to know about a topic, said at once, with the way to read on. */
function QuickAnswer({ about, joined }: { about: About; /** Signed up already, and waiting for a place. */ joined: boolean }) {
  const [a, b, c] = PRICES.map(p => `\u2066${p}\u2069`), base = import.meta.env.BASE_URL, spam = say("If an email from us is missing, please look in the spam folder too.");
  // In the example the start page is the dashboard, and the page "Plans" shows the plans.
  const answers: Partial<Record<About, { lines: string[]; ways?: [to: string, name: string][] }>> = {
    joining: joined ? { lines: [say("TraderBoard opens a few places at a time. We’ll email you as soon as it’s your turn."), spam] }
      : { lines: [say("Join the list, and we’ll email you when your place is ready. With an invite code from a member you come straight in."), spam], ways: [[`${base}sign-up`, say("Join the list")], [`${base}sign-in`, say("Sign in")]] },
    uses: { lines: [say("TraderBoard turns your trading history into one clear picture: which trades followed your plan, and what your feelings did to the rest.")], ways: inExample ? undefined : [[linkTo("/what-you-get"), say("What you get")], [linkTo("/#questions"), say("Common questions")]] },
    privacy: { lines: [say("Connections are read-only. We refuse any key that can withdraw money."), say("No other user can see your trades."), say("Delete your account and all your data at any time.")], ways: [[linkTo("/privacy"), say("Privacy")]] },
    plans: { lines: [say("It’s free during the beta. After that you choose a plan: {a}, {b} or {c} a month, in US dollars.", { a, b, c })], ways: [[inExample ? `${base}plans` : linkTo("/#plans"), say("Plans")]] },
    problem: { lines: [say("Tell us the page, what you did and what you saw. We see which browser you use, so you don’t need to write that.")] },
    idea: { lines: [say("This is a beta version: free to use and still growing. Your comments help shape it.")] },
  };
  const found = answers[about];
  return found ? (
    <section aria-labelledby="quick" className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <h2 id="quick" className="font-semibold">{say("A quick answer")}</h2>
      {found.lines.map(line => <p key={line} className="mt-1.5 leading-relaxed">{line}</p>)}
      {found.ways && <p className="mt-1.5 flex flex-wrap gap-x-6">{found.ways.map(([to, name]) => <a key={to} href={to} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-primary hover:underline">{name}<ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden /></a>)}</p>}
    </section>
  ) : null;
}

const Page = ({ children }: { children: ReactNode }) => (
  <div className="mx-auto max-w-3xl space-y-6 pb-8">
    <PageHead icon={MessageCircle} title={say("How can we help?")} question={canWrite && say("Choose a topic, write to us, and we’ll answer you by email.")} />
    {children}
  </div>
);
const problem = "mt-1.5 text-sm text-destructive empty:hidden", box = "mt-1.5 bg-card aria-[invalid=true]:border-destructive";

export default function Contact() {
  useNoCounting(); // what someone writes here is for us alone
  const { lang } = useI18n(), { user } = useUser();
  const [about, setAbout] = useState(() => TOPICS.find(t => t.id === new URLSearchParams(window.location.search).get("about"))?.id);
  const [message, setMessage] = useState(""), [typed, setTyped] = useState<string>(), email = typed ?? user?.primaryEmailAddress?.emailAddress ?? "";
  const [state, setState] = useState<"idle" | "busy" | "sent" | "failed" | "often">("idle"), [wrong, setWrong] = useState<"message" | "email">();
  const form = useRef<HTMLFormElement>(null), topic = TOPICS.find(t => t.id === about);

  const look = (part?: "message" | "email") => { setWrong(part); if (part) form.current?.querySelector<HTMLElement>(`#${part}`)?.focus(); return !part; };
  /** Whoever is putting it right needs no red line any more. */
  const fixing = (part: "message" | "email") => { if (wrong === part) setWrong(undefined); };
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const text = message.trim(), to = email.trim();
    if (!look(text.length < 3 ? "message" : isEmail(to) ? undefined : "email")) return;
    setState("busy");
    const website = form.current?.querySelector<HTMLInputElement>("[name=website]")?.value;
    const r = await fetch("/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ about, message: text, email: to, lang, website }) }).catch(() => null);
    if (r?.ok) { setMessage(""); setState("sent"); return; }
    const why = (await r?.json().catch(() => null))?.why, part = why === "message" || why === "email" ? why : undefined;
    setState(part ? "idle" : r?.status === 429 ? "often" : "failed");
    look(part);
  };

  if (!canWrite) return <Page><p className="leading-relaxed">{say("Writing to us isn’t possible here at the moment. Please come back later.")}</p></Page>;
  if (state === "sent") {
    return (
      <Page>
        <div role="status" tabIndex={-1} ref={el => el?.focus()} className="space-y-3 rounded-xl border border-primary/40 bg-primary/5 p-5 outline-none">
          <p className="flex items-center gap-2 text-lg font-semibold"><Check className="h-5 w-5 shrink-0 text-primary" aria-hidden />{say("Thank you. We got your message.")}</p>
          <p><Fill text={say("We’ll write to {email}")} parts={{ email: <bdi dir="ltr" className="inline-block max-w-full break-words font-semibold">{email.trim()}</bdi> }} /></p>
          <p className="text-sm text-muted-foreground">{say("If an email from us is missing, please look in the spam folder too.")}</p>
          <Button variant="outline" className="min-h-11" onClick={() => { setAbout(undefined); setState("idle"); }}>{say("Write another")}</Button>
        </div>
      </Page>
    );
  }
  return (
    <Page>
      <fieldset>
        <legend className="mb-3 text-lg font-semibold">{say("What is it about?")}</legend>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {TOPICS.map(({ id, name }) => {
            const Icon = ICONS[id];
            return (
              <label key={id} className={cn("relative flex min-h-14 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-semibold leading-snug transition-colors focus-within:ring-2 focus-within:ring-ring sm:min-h-24 sm:flex-col sm:items-start sm:justify-between sm:p-3.5",
                about === id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/60")}>
                <input type="radio" name="about" value={id} checked={about === id} onChange={() => setAbout(id)} className="sr-only" />
                <Icon className="h-5 w-5 shrink-0" aria-hidden />{say(name)}
              </label>
            );
          })}
        </div>
      </fieldset>
      {topic && (
        <>
          <QuickAnswer about={topic.id} joined={!!user} />
          <form ref={form} noValidate onSubmit={send} className="relative space-y-5">
            <div>
              <label htmlFor="message" className="font-semibold">{say("Your message")}</label>
              <Textarea id="message" dir="auto" rows={6} maxLength={3000} value={message} onChange={e => { setMessage(e.target.value); fixing("message"); }} placeholder={say(topic.ask)} aria-invalid={wrong === "message"} aria-describedby="message-problem" className={box} />
              <p id="message-problem" role="alert" className={problem}>{wrong === "message" && say("Please write a few words first.")}</p>
            </div>
            <div>
              <label htmlFor="email" className="font-semibold">{say("Your email, for our answer")}</label>
              <Input id="email" type="email" autoComplete="email" dir="ltr" maxLength={254} value={email} onChange={e => { setTyped(e.target.value); fixing("email"); }} placeholder="name@example.com" aria-invalid={wrong === "email"} aria-describedby="email-problem email-use" className={cn(box, "h-11 rtl:text-right")} />
              <p id="email-problem" role="alert" className={problem}>{wrong === "email" && say("Please check your email address.")}</p>
              <p id="email-use" className="mt-1.5 text-sm text-muted-foreground">{say("We use your email only to answer you.")}</p>
            </div>
            {/* Nobody sees this box. Robots fill in every one, and the server refuses what comes with it. */}
            <div aria-hidden className="sr-only"><input name="website" tabIndex={-1} autoComplete="off" /></div>
            {(state === "failed" || state === "often") && <p role="alert" className="text-sm text-destructive">{state === "often" ? say("You have sent many messages. Please try again in an hour.") : say("Your message was not sent. Please try again.")}</p>}
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
              <p className="max-w-md text-sm text-muted-foreground">{say("Only the TraderBoard team reads this. Never write a password or an exchange key here.")}</p>
              <Button type="submit" disabled={state === "busy"} className="min-h-11 px-10 max-sm:w-full">{state === "busy" ? say("Sending…") : say("Send")}</Button>
            </div>
          </form>
        </>
      )}
    </Page>
  );
}
