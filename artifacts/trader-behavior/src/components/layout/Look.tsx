import { Switch } from "@/components/ui/switch";
import { amountsHidden, setAmountsHidden } from "@/lib/currency";
import { Moon, Sun, SunMoon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { setTextSize, TEXT_SIZES, useTextSize } from "@/lib/density";
import { say, percent } from "@/lib/say";
import { useTheme } from "@/lib/theme-context";

/** Smaller or larger text, for the whole site. */
export function TextSize() {
  const at = TEXT_SIZES.indexOf(useTextSize());
  const step = (by: number, label: string, text: string, look: string) => (
    <button type="button" onClick={() => setTextSize(TEXT_SIZES[at + by])} disabled={!TEXT_SIZES[at + by]} aria-label={say(label)} title={say(label)} className={`px-3 py-1 max-md:min-h-10 max-md:min-w-10 font-semibold text-muted-foreground disabled:opacity-40 ${look}`}>{text}</button>
  );
  return (
    <div className="seg" role="group" aria-label={say("Text size")}>
      {step(-1, "Smaller text", "A−", "text-xs")}
      <span className="min-w-12 text-center text-xs tabular-nums">{percent(Math.round((TEXT_SIZES[at] / 16) * 100))}</span>
      {step(1, "Larger text", "A+", "text-sm")}
    </div>
  );
}

export function ThemeSwitch() {
  const { choice, setChoice } = useTheme();
  return (
    <div className="seg" role="group" aria-label={say("Colors")}>
      {([["light", Sun, "Light"], ["dark", Moon, "Dark"], ["auto", SunMoon, "Automatic"]] as const).map(([k, Icon, label]) => (
        <button key={k} type="button" aria-pressed={choice === k} title={k === "auto" ? say("Light or dark, like your device") : undefined} onClick={() => setChoice(k)} className="inline-flex items-center gap-1.5 px-3 py-1 max-md:min-h-10 text-xs font-semibold text-muted-foreground"><Icon aria-hidden className="h-3.5 w-3.5" />{say(label)}</button>
      ))}
    </div>
  );
}

/** In the top bar: light or dark, colours for color-blind eyes, the size of the text, and hiding amounts from people around. */
export function Look() {
  const { theme, gains, setGains } = useTheme(), Icon = theme === "dark" ? Moon : Sun;
  return (
    <Popover>
      <PopoverTrigger aria-label={say("Appearance")} title={say("Appearance")} className="grid h-8 w-8 max-md:h-10 max-md:w-10 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[state=open]:bg-muted"><Icon aria-hidden className="h-4 w-4" /></PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-auto space-y-3 rounded-2xl">
        <div className="space-y-1.5"><p className="text-xs font-medium text-muted-foreground">{say("Colors")}</p><ThemeSwitch /></div>
        <label className="flex cursor-pointer items-center justify-between gap-6 text-xs font-medium text-muted-foreground"><span>{say("Color-blind friendly")}<span className="block text-[11px] font-normal">{say("Gains in blue, losses in orange")}</span></span><Switch checked={gains === "blue"} onCheckedChange={on => setGains(on ? "blue" : "green")} /></label>
        <div className="space-y-1.5"><p className="text-xs font-medium text-muted-foreground">{say("Text size")}</p><TextSize /></div>
        <label className="flex cursor-pointer items-center justify-between gap-6 text-xs font-medium text-muted-foreground">{say("Hide amounts")}<Switch checked={amountsHidden()} onCheckedChange={setAmountsHidden} /></label>
      </PopoverContent>
    </Popover>
  );
}
