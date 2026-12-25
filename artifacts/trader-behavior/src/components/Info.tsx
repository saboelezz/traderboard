import { say } from "@/lib/say";
import { Tint } from "@/components/Amount";
import type { ReactNode } from "react";
import { ExternalLink, Info as InfoIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { entry, type Term } from "@/lib/glossary";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** A small ⓘ that opens a plain-language explanation. It opens on click, so nothing pops up while the mouse moves. */
export function Info({ term, className }: { term: Term; className?: string }) {
  const { lang } = useI18n();
  const e = entry(term, lang);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" data-info={term} aria-label={say("What is {name}?", { name: e.title })} onClick={ev => ev.stopPropagation()}
          className={cn("inline-flex shrink-0 items-center justify-center rounded-full p-0.5 text-muted-foreground/70 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary", className)}>
          <InfoIcon className="h-3 w-3" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={10} onClick={ev => ev.stopPropagation()} className="w-80 max-w-[calc(100vw-20px)] space-y-2 text-sm font-normal normal-case tracking-normal text-start whitespace-normal">
        <p className="font-semibold">{e.title}</p>
        <p className="leading-relaxed">{e.text}</p>
        {e.example && <p className="rounded-md bg-muted px-2.5 py-2 text-xs leading-relaxed"><b>{say("Example:")} </b><Tint text={e.example} /></p>}
        {e.read && <p className="text-xs text-muted-foreground leading-relaxed">{e.read}</p>}
        {e.link && (
          <a href={e.link.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
            {say(e.link.label)}<ExternalLink className="h-3 w-3" />
          </a>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** A label with its ⓘ. The label shortens in a narrow place, or takes two lines with `wrap`; the ⓘ always stays visible. */
export function Label({ term, wrap, children }: { term: Term; wrap?: boolean; children: ReactNode }) {
  return <span className="inline-flex items-center gap-0.5 max-w-full align-bottom"><span className={wrap ? "min-w-0" : "truncate"}>{children}</span><Info term={term} /></span>;
}
