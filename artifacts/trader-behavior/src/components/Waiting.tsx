import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { Bitcoin, Euro } from "lucide-react";
import { AccountSection } from "@/components/AccountSection";
import { Fill } from "@/components/Fill";
import { LanguageMenu } from "@/components/Languages";
import { Loading } from "@/components/Loading";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { linkTo } from "@/lib/address";
import { enterExample } from "@/lib/example";
import { useI18n } from "@/lib/i18n";
import { usePageTitle } from "@/lib/page-title";
import { inviteCode, PLACE } from "@/lib/place";
import { canWrite } from "@/lib/runtime-config";
import { say } from "@/lib/say";

const WHY: Record<string, string> = {
  unknown: "We don’t know this code. Please check it and try again.",
  used: "All invites of this code are used. You’re still on the list, and we’ll email you.",
  full: "Every place is taken for now. You’re still on the list, and we’ll email you.",
};

/** The first page of someone who signed up and waits for their place: a thank you, and a box for an invite code. */
export default function Waiting() {
  const { t, dir } = useI18n(), { signOut } = useClerk(), qc = useQueryClient(), email = useUser().user?.primaryEmailAddress?.emailAddress;
  usePageTitle("");
  const [linked] = useState(inviteCode.get), [code, setCode] = useState(linked), [busy, setBusy] = useState(!!linked), [problem, setProblem] = useState("");
  const use = async (typed: string) => {
    setBusy(true);
    setProblem("");
    const r = await fetch("/api/invites/use", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: typed }) }).catch(() => null);
    inviteCode.forget();
    if (r?.ok) return void qc.invalidateQueries({ queryKey: PLACE }); // the door opens
    const { why } = (await r?.json().catch(() => null)) ?? {};
    setProblem(r?.status === 429 ? "That was a lot of tries. Please wait ten minutes." : WHY[why] ?? "That did not work. Please try again.");
    setBusy(false);
  };
  // Whoever came with an invite link has nothing to type.
  useEffect(() => { if (linked) void use(linked); }, [linked]);
  if (linked && busy) return <Loading full />;
  const submit = (e: FormEvent) => { e.preventDefault(); void use(code); };
  return (
    <main dir={dir} className="chess-bg flex min-h-[100dvh] flex-col bg-brand px-4 py-4 text-white sm:px-8">
      <header className="dark flex flex-wrap items-center justify-between gap-3 text-white">
        <Logo size={34} className="text-brand-cream max-sm:text-[26px]!" />
        <nav className="flex items-center gap-1 sm:gap-3">
          <LanguageMenu />
          <Button variant="outline" className="btn-clear min-h-11 px-4" onClick={() => signOut()}>{t("nav.signOut")}</Button>
        </nav>
      </header>
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-8 py-10">
        <div className="space-y-4 text-center">
          <h1 className="text-balance font-name text-4xl font-bold leading-tight sm:text-5xl">{say("Thank you, we’re glad you’re here")}</h1>
          <p className="text-balance text-lg leading-relaxed text-white/85">{say("TraderBoard opens a few places at a time. We’ll email you as soon as it’s your turn.")}</p>
          {email && <p className="text-white/85"><Fill text={say("We’ll write to {email}")} parts={{ email: <bdi dir="ltr" className="break-all font-semibold text-white">{email}</bdi> }} /></p>}
        </div>
        <form onSubmit={submit} className="space-y-3 rounded-2xl bg-card p-5 text-foreground shadow-xl">
          <label htmlFor="invite" className="block font-semibold">{say("Have an invite code? Come straight in.")}</label>
          <div className="flex gap-2">
            <Input id="invite" dir="ltr" value={code} onChange={e => setCode(e.target.value)} maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-describedby="invite-problem" aria-invalid={!!problem} className="h-11 flex-1 text-base tracking-widest" />
            <Button type="submit" disabled={busy || !code.trim()} className="h-11 px-5">{say("Come in")}</Button>
          </div>
          <p id="invite-problem" role="status" className="text-sm text-destructive empty:hidden">{problem && say(problem)}</p>
        </form>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button variant="outline" className="btn-clear min-h-11" onClick={() => enterExample()}><Bitcoin aria-hidden />{say("Crypto example")}</Button>
          <Button variant="outline" className="btn-clear min-h-11" onClick={() => enterExample("mt")}><Euro aria-hidden />{say("Forex example")}</Button>
          <Button asChild variant="outline" className="btn-clear min-h-11"><Link href="/library">{say("Library")}</Link></Button>
          {canWrite && <Button asChild variant="outline" className="btn-clear min-h-11"><a href={linkTo("/contact?about=joining")}>{say("Contact us")}</a></Button>}
        </div>
        <details className="text-sm text-white/85">
          <summary className="cursor-pointer text-center">{say("Privacy and your account")}</summary>
          <div className="mt-4 text-foreground"><AccountSection /></div>
        </details>
      </div>
    </main>
  );
}
