import { useAuth } from "@clerk/react";
import { linkTo } from "@/lib/address";
import { COMPANY, SUPPORT_EMAIL } from "@/lib/company";
import { inExample } from "@/lib/example";
import { canWrite } from "@/lib/runtime-config";
import { say } from "@/lib/say";
import { Link } from "wouter";
import { ArrowRight, BookOpen, GraduationCap, Library as LibraryIcon, Mail, Mails, ShieldCheck } from "lucide-react";
import { useLibraryText } from "@/lib/library-text";
import { STREAMS, useLibrary } from "@/lib/library";

/** About TraderBoard, with the research it rests on (Resources). Open to everyone. */
export default function About() {
  const lx = useLibraryText(), { isSignedIn } = useAuth();
  const { data } = useLibrary();
  const items = data?.items ?? [];
  const count = (f: (i: (typeof items)[number]) => boolean) => items.filter(f).length;
  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      <section className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">{lx("aboutTitle")}</h1>
        <p className="text-sm leading-relaxed">{lx("aboutIntro")}</p>
        <p className="text-sm text-muted-foreground">{say("TraderBoard is a platform of {company}", { company: COMPANY })}.</p>
        <p className="text-sm">{say("This is a beta version: free to use and still growing. Your comments help shape it.")}</p>
        <ul className="space-y-1">
          {lx("aboutPoints").split("|").map(p => (
            <li key={p} className="flex items-start gap-2 text-sm text-muted-foreground"><ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-primary" />{p.trim()}</li>
          ))}
        </ul>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="flex items-center gap-2 font-semibold"><Mail className="h-4 w-4 text-primary" aria-hidden />{say("Contact us")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{say("Questions, ideas, or something that doesn’t work? Write to us, and we’ll answer you by email.")}</p>
          <a href={`mailto:${SUPPORT_EMAIL}`} dir="ltr" className="mt-1 inline-flex min-h-10 items-center text-sm font-semibold text-primary hover:underline">{SUPPORT_EMAIL}</a>
        </section>
        {canWrite && (
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="flex items-center gap-2 font-semibold"><Mails className="h-4 w-4 text-primary" aria-hidden />{say("Newsletter")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{say("What’s new in TraderBoard, and what studies say about trading habits. Now and then by email, and never trading signals.")}</p>
            <a href={linkTo("/newsletter")} className="mt-1 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-primary hover:underline">{say("Subscribe")}<ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden /></a>
          </section>
        )}
      </div>

      <section id="resources" className="rounded-xl border border-border bg-card p-4 space-y-4">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2"><BookOpen className="h-5 w-5 text-primary" />{lx("resTitle")}</h2>
          <p className="text-sm text-muted-foreground">{lx("resText")}</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[["resTotal", items.length], ["resCore", count(i => i.core)], ["resCrypto", count(i => i.market === "crypto")], ["resBooks", count(i => i.kind === "book")]].map(([k, n]) => (
            <div key={k} className="rounded-lg border border-border p-3">
              <div className="text-xl font-bold tabular-nums"><bdi dir="ltr">{data ? n : "-"}</bdi></div>
              <div className="text-[11px] text-muted-foreground">{lx(k as string)}</div>
            </div>
          ))}
        </div>
        <div className="grid sm:grid-cols-2 gap-2">
          {STREAMS.map(s => (
            <div key={s} className="rounded-lg border border-border p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold">{lx(`s_${s}`)}</span>
                <bdi dir="ltr" className="text-xs tabular-nums text-muted-foreground">{data ? count(i => i.stream === s || (s === "strategies" && !!i.strategies)) : "-"}</bdi>
              </div>
              <p className="text-xs text-muted-foreground mt-1">{lx(`s_${s}Text`)}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <Link href="/library" className="inline-flex items-center gap-1.5 text-primary hover:underline"><LibraryIcon className="h-4 w-4" />{lx("openLibrary")}</Link>
          {/* A page of members: a visitor would be asked to sign in. */}
          {(inExample || isSignedIn) && <Link href="/research" className="inline-flex items-center gap-1.5 text-primary hover:underline"><GraduationCap className="h-4 w-4" />{lx("openHabits")}</Link>}
        </div>
      </section>
    </div>
  );
}
