import type { ReactNode } from "react";
import { Link } from "wouter";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { hover } from "@/components/FollowTip";
import { cn } from "@/lib/utils";

/**
 * Facts that have a page of their own: each says its answer in one line here, and opens that page for the same dates.
 * `to` is the page's name; `tip` holds the figures behind the line.
 */
export interface Line { id: string; icon: LucideIcon; name: string; text: ReactNode; href: string; to: string; tip?: () => ReactNode }

export function Lines({ rows, className }: { rows: (Line | false | null | undefined)[]; className?: string }) {
  const there = rows.filter((r): r is Line => !!r);
  return (
    <ul className={cn("-mx-2 grid gap-x-6 gap-y-1", there.length > 1 && "lg:grid-cols-2", className)}>
      {there.map(({ id, icon: Icon, name, text, href, to, tip }) => (
        <li key={id} className="min-w-0">
          <Link href={href} data-own-tip="" {...(tip && hover(tip))} className="group flex h-full items-start gap-3 rounded-lg px-2 py-2 hover:bg-muted/50">
            <span aria-hidden className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-muted"><Icon className="h-4 w-4 text-primary" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] text-muted-foreground">{name}</span>
              <span className="block text-sm font-medium leading-5">{text}</span>
            </span>
            <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary group-hover:underline">{to}<ArrowRight aria-hidden className="h-3 w-3 rtl:rotate-180" /></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
