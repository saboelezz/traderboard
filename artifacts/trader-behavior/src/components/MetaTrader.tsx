import { useState, type ReactNode } from "react";
import { Fill } from "@/components/Fill";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** MetaTrader's own names on its screen, which are English in our steps in every language. */
export const Name = ({ children }: { children: string }) => <b className="whitespace-nowrap rounded border border-current/25 px-1.5 py-0.5 text-[0.9em] font-semibold"><bdi dir="ltr">{children}</bdi></b>;
const VERSIONS = {
  "5": { tab: "History", save: <><Name>Report</Name> › <Name>HTML</Name></>, help: "https://www.metatrader5.com/en/terminal/help/trading_advanced/history_report" },
  "4": { tab: "Account History", save: <Name>Save as Report</Name>, help: "https://www.metatrader4.com/en/trading-platform/help/overview/terminal/terminal_account_history" },
};

export type Version = keyof typeof VERSIONS;
export function VersionTabs({ version, onVersion }: { version: Version; onVersion: (v: Version) => void }) {
  return (
    <div role="group" aria-label={say("Your MetaTrader")} className="inline-flex rounded-lg border border-current/25 p-0.5">
      {(["5", "4"] as const).map(k => (
        <button key={k} type="button" aria-pressed={version === k} onClick={() => onVersion(k)}
          className={cn("min-h-9 rounded-md px-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", version === k ? "bg-primary text-primary-foreground" : "opacity-75 hover:opacity-100")}>MetaTrader {k}</button>
      ))}
    </div>
  );
}
export const Step = ({ n, children }: { n: number; children: ReactNode }) => (
  <li className="flex gap-3 leading-relaxed"><span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{n}</span>{children}</li>
);

/** How to save a report in MetaTrader 5 or 4 and bring it here. `last` is what to do with the file on this page. */
export function MetaTraderSteps({ last, className }: { last: string; className?: string }) {
  const [version, setVersion] = useState<Version>("5"), v = VERSIONS[version];
  const steps = [
    <Fill text={say("Open the {tab} tab at the bottom of MetaTrader, right-click it and choose {all}.")} parts={{ tab: <Name>{v.tab}</Name>, all: <Name>All History</Name> }} />,
    <Fill text={say("Right-click again and choose {save}.")} parts={{ save: v.save }} />,
    last,
  ];
  return (
    <div className={cn("space-y-4", className)}>
      <VersionTabs version={version} onVersion={setVersion} />
      <ol className="space-y-3">{steps.map((step, i) => <Step key={i} n={i + 1}><span className="min-w-0">{step}</span></Step>)}</ol>
      <p className="text-sm opacity-75">{say("Do this in MetaTrader on your computer. We never ask for your MetaTrader password.")} <a href={v.help} target="_blank" rel="noreferrer" className="rounded underline underline-offset-4 hover:no-underline">{say("MetaTrader's own help")}</a></p>
    </div>
  );
}
