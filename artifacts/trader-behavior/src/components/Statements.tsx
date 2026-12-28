import { useEffect, type ReactNode } from "react";
import { Banknote, Receipt, SlidersHorizontal, Wallet } from "lucide-react";
import { useLocation } from "wouter";
import { PageHead, PageTabs } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import type { Kind } from "@/lib/calendar-days";
import { useI18n } from "@/lib/i18n";
import { EXTRAS, STATEMENTS, keepStatement, type useStatementOptions } from "@/lib/results-options";
import { say } from "@/lib/say";

/** The head of Statements: Profit & Loss, Cash Flow and the expenses that both take off at the end. `children` is what this one can be set to. */
export function StatementsHead({ question, children }: { question: string; children?: ReactNode }) {
  const { t } = useI18n(), title = t("nav.statements"), [here] = useLocation();
  useEffect(() => { const s = STATEMENTS.find(x => x === here); if (s) keepStatement(s); }, [here]);
  return (
    <div className="space-y-4">
      <PageHead icon={Receipt} title={title} question={question} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <PageTabs label={title} tabs={[{ href: "/income", icon: Receipt, name: t("nav.pnl") }, { href: "/cash-flow", icon: Banknote, name: t("nav.cashFlow") }, { href: "/expenses", icon: Wallet, name: say("Expenses") }]} />
        <div className="flex flex-wrap items-center gap-2 max-md:min-w-0">{children}</div>
      </div>
    </div>
  );
}

/** The same choices as in Settings, for the statement on screen. */
export function StatementOptions({ of, options }: { of: Kind; options: ReturnType<typeof useStatementOptions> }) {
  return (
    <Popover>
      <PopoverTrigger asChild><Button size="sm" variant="outline" className="gap-1.5"><SlidersHorizontal className="h-4 w-4" />{say("View options")}</Button></PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        {EXTRAS.filter(e => !e.on || e.on === of).map(e => (
          <label key={e.key} className="flex cursor-pointer items-start justify-between gap-4">
            <span><span className="block text-sm font-medium">{say(e.name)}</span><span className="block text-xs text-muted-foreground">{say(e.about)}</span></span>
            <Switch checked={options.on(e.key)} onCheckedChange={on => options.set(e.key, on)} aria-label={say(e.name)} />
          </label>
        ))}
      </PopoverContent>
    </Popover>
  );
}
