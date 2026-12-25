import { useEffect, useState } from "react";
import { say, when } from "@/lib/say";
import { cn } from "@/lib/utils";

/**
 * "Live · 4 s ago", or since when the numbers stand still. `age`: how old the numbers were, in seconds, when they came
 * at `got` (the visitor's clock); `within`: up to what age they count as live.
 */
export function LiveSince({ age, got, within, live = true, title }: { age: number; got: number; within: number; live?: boolean; title?: string }) {
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick(n => n + 1), 1_000); return () => clearInterval(id); }, []);
  const s = Math.max(0, Math.round(age + (Date.now() - got) / 1000)), now = live && s < within;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground" title={title}>
      <span aria-hidden className={cn("h-2 w-2 rounded-full", now ? "bg-emerald-500" : "bg-amber-500")} />
      {now ? <span><b className="text-emerald-600 dark:text-emerald-400">{say("Live")}</b> {s < 2 ? say("just now") : s < 100 ? say("{n} s ago", { n: s }) : say("{n} min ago", { n: Math.round(s / 60) })}</span>
        : say("Last read {time}", { time: when(Date.now() - s * 1000, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })}
    </span>
  );
}
