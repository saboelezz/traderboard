import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCircle2, Copy, Download, EyeOff, FileUp, Laptop, Loader2, LockKeyhole, ShieldCheck, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LINKS_KEY, useAgo, useExchangeLinks } from "@/components/ExchangeLinks";
import { Fill } from "@/components/Fill";
import { Name, Step, VersionTabs, type Version } from "@/components/MetaTrader";
import { say } from "@/lib/say";

/**
 * Connects a customer's own MetaTrader: a small add-on in it sends each trade here (public/metatrader/TraderBoard.mq5,
 * read by api-server routes/metatrader.ts). MetaTrader has no keys that can only read, and we never ask for a password.
 */
const SITE = "https://traderboard.io";
const file = (name: string) => `${import.meta.env.BASE_URL}metatrader/${name}`;

/** Something to paste in MetaTrader, with its own button. */
function ToCopy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const id = setTimeout(() => setDone(false), 2000); return () => clearTimeout(id); }, [done]);
  return (
    <span className="mt-2 flex max-w-full items-center gap-2 rounded-lg border border-border bg-muted/40 ps-3">
      <bdi dir="ltr" className="min-w-0 flex-1 break-all py-2 font-mono text-xs">{text}</bdi>
      <Button type="button" size="sm" variant="ghost" className="shrink-0 gap-1.5" onClick={() => navigator.clipboard.writeText(text).then(() => setDone(true), () => window.prompt(say("Copy"), text))}>
        {done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{done ? say("Copied") : say("Copy")}
      </Button>
    </span>
  );
}

export function MetaTraderLive({ onReport }: { onReport: () => void }) {
  const [version, setVersion] = useState<Version>("5"), qc = useQueryClient(), ago = useAgo();
  const [waiting, setWaiting] = useState(false);
  const { data } = useExchangeLinks(waiting ? 5_000 : 60_000), link = data?.links.find(l => l.exchange === "metatrader"), here = !!link?.lastOkAt;
  const code = useMutation({
    mutationFn: async (renew: boolean): Promise<string> => {
      const r = await fetch("/api/metatrader/code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ renew }) });
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()).code;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: LINKS_KEY }),
  });
  useEffect(() => setWaiting(!!code.data && !here), [code.data, here]);
  // The first trades are in: every page asks again.
  useEffect(() => { if (here) void qc.invalidateQueries(); }, [here, qc]);

  if (data && !data.available) return <p className="text-sm text-muted-foreground">{say("Live connections are switched off on this server. You can still send a report.")}</p>;
  // shortcut: the MetaTrader 4 steps wait for TraderBoard.ex4 (LAUNCH.md, MetaTrader); then this part and `onReport` go.
  if (version === "4") return (
    <div className="space-y-4 text-sm">
      <VersionTabs version={version} onVersion={setVersion} />
      <p>{say("The add-on for MetaTrader 4 is on its way. Its report brings in all your trades today.")}</p>
      <Button type="button" size="sm" className="gap-2" onClick={onReport}><FileUp className="h-4 w-4" />{say("Send a report")}</Button>
    </div>
  );
  const steps: ReactNode[] = [
    <>
      <p>{say("Download the add-on and put it in MetaTrader's own folder.")}</p>
      <Button asChild size="sm" className="my-2 gap-2"><a href={file("TraderBoard.ex5")} download data-testid="mt-download"><Download className="h-4 w-4" />{say("Add-on for MetaTrader {n}", { n: version })}</a></Button>
      <p className="text-muted-foreground"><Fill text={say("In MetaTrader open {menu}. Put the file in {folder}, then close MetaTrader and open it again.")} parts={{ menu: <><Name>File</Name> › <Name>Open Data Folder</Name></>, folder: <><Name>MQL5</Name> › <Name>Experts</Name></> }} /></p>
    </>,
    <>
      <p><Fill text={say("Allow our address. Open {menu}, tick {box} and add this line:")} parts={{ menu: <><Name>Tools</Name> › <Name>Options</Name> › <Name>Expert Advisors</Name></>, box: <Name>Allow WebRequest for listed URL</Name> }} /></p>
      <ToCopy text={SITE} />
    </>,
    <>
      <p><Fill text={say("Drag {name} from the {list} list onto any chart, and paste your own code under {tab}.")} parts={{ name: <Name>TraderBoard</Name>, list: <Name>Navigator</Name>, tab: <Name>Inputs</Name> }} /></p>
      {code.data ? <ToCopy text={code.data} /> : (
        <Button type="button" size="sm" variant="outline" className="mt-2 gap-2" disabled={code.isPending} data-testid="mt-code" onClick={() => code.mutate(false)}>
          {code.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}{link ? say("Show my code") : say("Get my code")}
        </Button>
      )}
      {code.isError && <p role="alert" className="mt-1 text-xs text-destructive">{say("That did not work. Please try again.")}</p>}
      {code.data && <button type="button" className="mt-1 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => { if (window.confirm(say("Make a new code? The old one stops working, and you paste the new one in MetaTrader."))) code.mutate(true); }}>{say("Make a new code")}</button>}
    </>,
    <p>{say("Leave MetaTrader open. Your whole history arrives first, then every new trade within seconds.")}</p>,
  ];
  return (
    <div className="space-y-4 text-sm">
      <VersionTabs version={version} onVersion={setVersion} />
      <ol className="space-y-5">{steps.map((s, i) => <Step key={i} n={i + 1}><div className="min-w-0">{s}</div></Step>)}</ol>
      <p role="status" className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-3 font-medium" data-testid="mt-status">
        {here ? <><CheckCircle2 aria-hidden className="h-4 w-4 shrink-0 text-green-500" />{say("Your MetaTrader is connected. Last heard from it: {when}", { when: ago(link!.lastOkAt!) })}</>
          : waiting ? <><Loader2 aria-hidden className="h-4 w-4 shrink-0 animate-spin text-primary" />{say("Waiting for your MetaTrader. This changes by itself when it says hello.")}</>
          : <><Laptop aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />{say("Do this on the computer where MetaTrader runs. It takes about three minutes.")}</>}
      </p>
    </div>
  );
}

/** Beside the steps: why it is safe. Each line is something the add-on's own code shows. */
export function MetaTraderSafe() {
  const facts: [LucideIcon, string, string][] = [
    [ShieldCheck, say("It only reads"), say("The add-on has no way to open, change or close a trade. It works with automatic trading switched off.")],
    [EyeOff, say("Your password stays yours"), say("We never ask for your MetaTrader password, not even the one that can only look.")],
    [Laptop, say("It runs in MetaTrader on a computer"), say("MetaTrader's phone app can't hold add-ons. When your computer is off, nothing is lost: the missing trades arrive the next time you open it.")],
  ];
  return (
    <div className="space-y-4 text-sm">
      <ul className="space-y-4">{facts.map(([Icon, title, text]) => (
        <li key={title} className="flex gap-2.5"><Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><div className="space-y-0.5"><p className="font-medium">{title}</p><p className="text-xs leading-relaxed text-muted-foreground">{text}</p></div></li>
      ))}</ul>
      <a href={file("TraderBoard.mq5")} download className="text-xs text-primary hover:underline">{say("Read the add-on's code yourself")}</a>
    </div>
  );
}
