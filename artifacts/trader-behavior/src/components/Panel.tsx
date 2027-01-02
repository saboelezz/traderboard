import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import type { LucideIcon } from "lucide-react";
import { hover } from "@/components/FollowTip";
import { Label as Explain } from "@/components/Info";
import type { Term } from "@/lib/glossary";
import { fold } from "@/lib/cards";
import { longAmounts } from "@/lib/currency";
import { cn } from "@/lib/utils";

/** What the calendar, the statement and the Review, Risk and Fundamentals pages are built of. */

/** The page's name, the one question it answers, and its dates. */
export function PageHead({ icon: Icon, title, question, children }: { icon: LucideIcon; title: string; question?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><Icon aria-hidden className="h-6 w-6 text-primary" />{title}</h1>
        {question && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{question}</p>}
      </div>
      {children}
    </div>
  );
}

/** Two pages that share one place in the menu. */
export function PageTabs({ label, tabs }: { label: string; tabs: { href: string; icon: LucideIcon; name: string }[] }) {
  const [here] = useLocation();
  return (
    <nav className="seg" aria-label={label}>
      {tabs.map(({ href, icon: Icon, name }) => (
        <Link key={href} href={href} aria-current={here === href ? "page" : undefined} className={cn("inline-flex items-center gap-1.5 px-5 py-1.5 text-sm font-semibold max-md:min-h-10 max-md:px-3", here !== href && "text-muted-foreground")}><Icon aria-hidden className="h-4 w-4 max-md:hidden" />{name}</Link>
      ))}
    </nav>
  );
}

export function Panel({ title, icon: Icon, note, aside, className, folds, children }: { /** Starts closed on a phone. */ folds?: boolean; title: ReactNode; icon?: LucideIcon; note?: ReactNode; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section ref={folds ? fold : undefined} className={cn(folds && "fold", "min-w-0 rounded-xl border border-border bg-card p-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-1.5 font-semibold max-md:[&>span]:min-w-0 max-md:[&_.truncate]:whitespace-normal">{Icon && <Icon aria-hidden className="h-4 w-4 shrink-0 text-primary" />}{title}</h2>
        {aside}
      </div>
      {note && <p className="mt-0.5 max-w-3xl text-xs text-muted-foreground">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** One of the figures at the head of a page. A number that can be clicked brings its own hover box; `tip` is for one that leads somewhere (`href`). */
export function Figure({ label, term, value, sub, href, tip }: { label: string; term?: Term; value: ReactNode; sub?: ReactNode; href?: string; tip?: () => ReactNode }) {
  const box = "block min-w-0 rounded-xl border border-border bg-card px-3 py-2.5", inside = (
    <>
      <span className="block text-[11px] uppercase tracking-wide text-muted-foreground max-md:[&_.truncate]:whitespace-normal md:truncate">{term ? <Explain term={term}>{label}</Explain> : label}</span>
      <span className="block text-lg font-bold leading-tight">{value}</span>
      {sub && <span className="block text-[11px] leading-snug text-muted-foreground">{sub}</span>}
    </>
  );
  return href ? <Link href={href} {...(tip && hover(tip))} className={cn(box, "transition-colors hover:border-primary/60")}>{inside}</Link> : <div className={box}>{inside}</div>;
}

/** One number with its name above and a few words under it. `href` makes it a link. */
export function Tile({ label, value, note, tip, href }: { label: ReactNode; value: ReactNode; note?: ReactNode; tip?: () => ReactNode; href?: string }) {
  const box = "block min-w-0 rounded-lg bg-muted/60 px-3 py-2", inside = (
    <>
      <span className="block text-[11px] text-muted-foreground">{label}</span>
      <span className={cn("block text-lg font-bold leading-tight", longAmounts() && "text-base")}>{value}</span>
      {note && <span className="block text-[11px] leading-snug text-muted-foreground">{note}</span>}
    </>
  );
  return href ? <Link href={href} {...(tip && hover(tip))} className={cn(box, "hover:bg-muted")}>{inside}</Link> : <div {...(tip && hover(tip))} className={box}>{inside}</div>;
}

/** Two or three ways to look at the same thing. */
export function Switch<K extends string>({ value, options, onChange, label }: { value: K; options: readonly (readonly [K, string])[]; onChange: (k: K) => void; label: string }) {
  return (
    <div className="seg text-xs" role="group" aria-label={label}>
      {options.map(([k, name]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={cn("px-3 py-1 font-medium", value !== k && "text-muted-foreground")}>{name}</button>)}
    </div>
  );
}

/** A name, a bar as long as its part of `most`, and the amount. Green made money, red lost it. */
export function ShareBar({ name, note, v, most, value, paint }: { name: ReactNode; note?: ReactNode; v: number; most: number; value: ReactNode; paint?: string }) {
  return (
    <>
      <span className="flex items-baseline justify-between gap-2 text-sm">
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5"><span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>{note != null && <span className="text-[11px] text-muted-foreground">{note}</span>}</span>
        <span className="shrink-0 font-semibold">{value}</span>
      </span>
      <span aria-hidden className="mt-1 block h-1.5 rounded-full bg-muted">
        <span className="block h-full rounded-full" style={{ width: `${most && v ? Math.max(1.5, (Math.abs(v) / most) * 100) : 0}%`, background: paint ?? (v >= 0 ? "var(--up-600)" : "var(--down-600)") }} />
      </span>
    </>
  );
}

export const TH = "px-3 py-2 font-medium first:ps-4 last:pe-4", TD = "px-3 py-2 first:ps-4 last:pe-4";
