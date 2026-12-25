import type { ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** A short button for each thing trades can be chosen by; its list takes one or more. For pages where bars of the same would only repeat another page. */
export interface PickItem { key: string; name: string; icon?: ReactNode; n: number }
export function PickMenu({ name, items, picked = [], onPick, onClear }: { name: string; items: PickItem[]; picked?: string[]; onPick: (key: string) => void; onClear: () => void }) {
  const on = picked.length > 0, text = picked.length === 1 ? items.find(i => i.key === picked[0])?.name ?? picked[0] : say("{n} chosen", { n: picked.length });
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={cn("inline-flex h-8 max-w-56 items-center gap-1.5 rounded-lg border bg-card px-2.5 text-xs hover:border-primary/60", on ? "border-primary text-primary" : "border-border")}>
          <span className={cn("shrink-0", !on && "text-muted-foreground")}>{name}{on && ":"}</span>{on && <span className="truncate font-semibold">{text}</span>}<ChevronDown aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1.5">
        <ul className="max-h-72 overflow-y-auto" role="group" aria-label={name}>
          {items.map(i => {
            const chosen = picked.includes(i.key);
            return (
              <li key={i.key}>
                <button type="button" role="checkbox" aria-checked={chosen} onClick={() => onPick(i.key)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted">
                  <span aria-hidden className={cn("grid h-4 w-4 shrink-0 place-items-center rounded border", chosen ? "border-primary bg-primary text-primary-foreground" : "border-input")}>{chosen && <Check className="h-3 w-3" />}</span>
                  {i.icon}<span className="min-w-0 flex-1 truncate">{i.name}</span><bdi dir="ltr" className="text-xs tabular-nums text-muted-foreground">{i.n.toLocaleString("en-US")}</bdi>
                </button>
              </li>
            );
          })}
        </ul>
        {on && <button type="button" onClick={onClear} className="mt-1 w-full rounded-md px-2 py-1.5 text-start text-xs font-semibold text-primary hover:bg-muted">{say("Show all")}</button>}
      </PopoverContent>
    </Popover>
  );
}
