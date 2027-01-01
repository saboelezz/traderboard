import { COMPANY } from "@/lib/company";
import { Link } from "wouter";
import { useI18n } from "@/lib/i18n";
import { PRIVACY, TERMS, UPDATED, type Doc } from "@/lib/legal-text";
import type { Lang } from "@/lib/i18n";
import { linkTo } from "@/lib/address";
import { canWrite } from "@/lib/runtime-config";
import { directed, say, when } from "@/lib/say";

/** Privacy policy and terms. The words are in lib/legal-text.ts. */
function LegalPage({ docs }: { docs: Record<Lang, Doc> }) {
  const { lang, dir } = useI18n();
  const d = docs[lang];
  return (
    <article lang={lang} dir={dir} className="mx-auto max-w-3xl space-y-6 px-4 py-8 text-foreground">
      <header className="space-y-1">
        <Link href="/" className="tap text-sm text-primary hover:underline">{d.back}</Link>
        <h1 className="text-3xl font-bold tracking-tight">{d.title}</h1>
        <p className="text-sm text-muted-foreground">{d.updated}: {when(`${UPDATED}T12:00:00`, { dateStyle: "long" })}</p>
      </header>
      {d.sections.map(([heading, paragraphs]) => (
        <section key={heading} className="space-y-2">
          <h2 className="text-lg font-semibold">{heading}</h2>
          {paragraphs.map(p => <p key={p} className="leading-relaxed text-muted-foreground">{directed(p)}</p>)}
        </section>
      ))}
      <div className="space-y-1 border-t border-border pt-4 text-sm">
        <p className="font-medium"><bdi dir="ltr">{COMPANY}</bdi></p>
        {canWrite && <p>{d.contact} <a href={linkTo("/contact?about=privacy")} className="tap text-primary hover:underline">{say("Contact us")}</a></p>}
      </div>
    </article>
  );
}

export const Privacy = () => <LegalPage docs={PRIVACY} />;
export const Terms = () => <LegalPage docs={TERMS} />;
