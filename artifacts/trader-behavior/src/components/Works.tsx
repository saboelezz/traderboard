import { Suspense } from "react";
import { BookOpen, ExternalLink, ScrollText } from "lucide-react";
import type { Item } from "@/lib/library";
import { useFound } from "@/lib/library-found";
import { say } from "@/lib/say";
import type { RULES } from "@/lib/strategies";

export const sourceOf = (i: Item): string => i.doi ?? i.url ?? `https://scholar.google.com/scholar?q=${encodeURIComponent(`"${i.title}"`)}`;
/** "Curtis Faith, 2007" */
export const citeOf = (i: Item): string => [i.authors.slice(0, 2).join(" & ") + (i.more || i.authors.length > 2 ? " et al." : ""), i.year].filter(Boolean).join(", ");

/** Books and studies from the library: what each says in our words, then its name. A click opens the source. */
export const Works = ({ items }: { items: Item[] }) => <Suspense fallback={null}><List items={items} /></Suspense>;
function List({ items }: { items: Item[] }) {
  const found = useFound();
  return (
    <ul className="divide-y divide-border/60">
      {items.map(i => {
        const Icon = i.kind === "book" ? BookOpen : ScrollText;
        return (
          <li key={i.id}>
            <a href={sourceOf(i)} target="_blank" rel="noreferrer" className="group -mx-2 flex items-start gap-3 rounded-lg px-2 py-2.5 hover:bg-muted/50">
              <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                {i.found && <span className="block text-sm leading-relaxed">{found(i.found)}</span>}
                <span dir="ltr" className="mt-0.5 block text-start text-xs text-muted-foreground"><span className="group-hover:text-primary group-hover:underline">{i.title}</span> · {citeOf(i)}</span>
              </span>
              <ExternalLink aria-hidden className="mt-1 h-3 w-3 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
/** The study a rule rests on, as a small link; pointing at it tells what the study found. */
export function RuleSource({ rule, items }: { rule: (typeof RULES)[number]; items: Item[] }) {
  const i = items.find(x => x.id === rule.source);
  return i ? <Suspense fallback={null}><Why i={i} /></Suspense> : null;
}
function Why({ i }: { i: Item }) {
  const found = useFound();
  return <a href={sourceOf(i)} target="_blank" rel="noreferrer" title={i.found && found(i.found)} className="text-xs text-muted-foreground hover:text-primary hover:underline">{say("Why")}: <bdi>{i.authors.slice(0, 2).map(a => a.split(" ").pop()).join(" & ")}{i.more || i.authors.length > 2 ? " et al." : ""}, {i.year}</bdi></a>;
}
/** Those that speak about a strategy: summed up by us first, a book and a study in turn, so both kinds are seen at once. */
export function worksOf(items: Item[], strategy: string): Item[] {
  const mine = items.filter(i => i.strategies?.includes(strategy)), own = (i: Item) => (i.strategies![0] === strategy ? 0 : 1), byOwn = (a: Item, b: Item) => own(a) - own(b);
  const books = mine.filter(i => i.found && i.kind === "book").sort(byOwn), studies = mine.filter(i => i.found && i.kind !== "book").sort(byOwn);
  const turns = Array.from({ length: Math.max(books.length, studies.length) }, (_, k) => [books[k], studies[k]]).flat().filter((i): i is Item => !!i);
  return [...turns, ...mine.filter(i => !i.found)];
}
