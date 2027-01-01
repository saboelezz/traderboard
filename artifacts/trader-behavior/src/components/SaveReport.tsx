import { useEffect, useRef, useState } from "react";
import { Check, ClipboardCopy, Download, FileImage, FileSpreadsheet, FileText, Globe, Link2, Loader2, Mail, MessageSquareText, Printer, Share2, Table2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { amountsHidden } from "@/lib/currency";
import type { Doc, DocTable } from "@/lib/report-files";
import { useTheme } from "@/lib/theme-context";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";
import fonts from "@/fonts.css?url";

type How = "pdf" | "excel" | "word" | "picture" | "page" | "csv" | "print" | "tables" | "text" | "mail" | "link" | "share";
const FILES: [How, LucideIcon, string, string][] = [
  ["pdf", FileText, "PDF", "Pages ready to send or print"],
  ["excel", FileSpreadsheet, "Excel", "Every table and trade, with a chart"],
  ["word", FileText, "Word", "To write your own notes in"],
  ["picture", FileImage, "Picture", "The main figures and the chart"],
  ["page", Globe, "Web page", "One file that opens anywhere"],
  ["csv", Table2, "CSV", "Every trade, for other programs"],
];
const SENDS: [How, LucideIcon, string, string][] = [
  ["print", Printer, "Print", "On paper, through your browser"],
  ["share", Share2, "Share", "Send the picture to an app"],
  ["mail", Mail, "E-mail", "Opens a message with the summary"],
  ["text", MessageSquareText, "Copy as text", "A few lines for a message"],
  ["tables", ClipboardCopy, "Copy the tables", "Paste them into Excel or Word"],
  ["link", Link2, "Copy the link", "Opens this same report for you"],
];
const TYPES = { pdf: "application/pdf", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", png: "image/png", html: "text/html", csv: "text/csv" };
type Ending = keyof typeof TYPES;

const canShare = (): boolean => { try { return !!navigator.canShare?.({ files: [new File([""], "x.png", { type: "image/png" })] }); } catch { return false; } };
function keep(body: BlobPart, name: string, ending: Ending) {
  const url = URL.createObjectURL(new Blob([body], { type: TYPES[ending] })), a = document.createElement("a");
  a.href = url; a.download = `${name}.${ending}`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
/** Printed from a page of its own, kept out of sight, so nothing but the report is on the paper. */
function print(html: string): Promise<void> {
  return new Promise(done => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;width:1100px;height:800px;left:-9999px;top:0;border:0";
    frame.onload = async () => {
      const w = frame.contentWindow!;
      await Promise.race([w.document.fonts.ready, new Promise(r => setTimeout(r, 2500))]);
      w.addEventListener("afterprint", () => setTimeout(() => frame.remove(), 500));
      w.focus(); w.print(); done();
    };
    frame.srcdoc = html;
    document.body.append(frame);
  });
}

/** Every way to take a report along. The files are made here in the browser; nothing is sent anywhere. */
export default function SaveReport({ make, trades, link, disabled }: { make: (hide: boolean) => Doc; trades: () => DocTable; link: string; disabled: boolean }) {
  const [open, setOpen] = useState(false), [hide, setHide] = useState(amountsHidden), [busy, setBusy] = useState<How | null>(null), [said, setSaid] = useState<{ how: How; text: string; bad?: boolean } | null>(null);
  const live = useRef(true), { gains } = useTheme();
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const tell = (how: How, text: string, bad?: boolean) => { if (live.current) setSaid({ how, text, bad }); };

  const run = async (how: How) => {
    setBusy(how); setSaid(null);
    try {
      const d = make(hide), files = await import("@/lib/report-files");
      files.paintGains(gains);
      const file = async (body: BlobPart | Promise<Uint8Array>, ending: Ending) => { keep(await body as BlobPart, d.file, ending); tell(how, say("Saved in your downloads.")); };
      const copied = () => tell(how, say("Copied. Paste it where you want it."));
      if (how === "excel") await file(files.toExcel({ ...d, tables: [...d.tables.filter(t => t.title !== trades().title), trades()] }), "xlsx");
      else if (how === "page") await file(files.toPage(d), "html");
      else if (how === "csv") await file(files.toCsv(d, trades()), "csv");
      else if (how === "print") await print(files.toPage(d, fonts));
      else if (how === "text") { await navigator.clipboard.writeText(files.toText(d)); copied(); }
      else if (how === "link") { await navigator.clipboard.writeText(new URL(link, location.href).href); copied(); }
      else if (how === "tables") {
        const { html, text } = files.toPaste(d);
        await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]);
        copied();
      } else if (how === "mail") location.href = `mailto:?subject=${encodeURIComponent(`${d.title} · ${d.period}`)}&body=${encodeURIComponent(files.toText(d))}`;
      else {
        const paint = await import("@/lib/report-paint");
        if (how === "pdf") await file(paint.toPdf(d, n => tell(how, say("Making page {n}", { n }))), "pdf");
        else if (how === "word") await file(files.toWord(d, await paint.chartPicture(d)), "docx");
        else if (how === "picture") await file(paint.toPicture(d), "png");
        else await navigator.share({ title: `${d.title} · ${d.period}`, files: [new File([await paint.toPicture(d) as BlobPart], `${d.file}.png`, { type: "image/png" })] });
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") { console.error(e); tell(how, say("That did not work. Please try again."), true); }
    } finally { if (live.current) setBusy(null); }
  };
  const tile = ([how, Icon, name, about]: typeof FILES[number]) => (
    <button key={how} type="button" data-save={how} disabled={!!busy} onClick={() => void run(how)}
      className="group flex items-start gap-2.5 rounded-lg border border-border bg-card p-2.5 text-start transition-colors enabled:hover:border-primary/60 enabled:hover:bg-primary/5 disabled:opacity-60">
      <span className="mt-0.5 text-primary">{busy === how ? <Loader2 className="h-4 w-4 animate-spin" /> : said?.how === how && !said.bad ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}</span>
      <span className="min-w-0"><span className="block text-sm font-medium leading-5">{say(name)}</span><span className="block text-[11px] leading-4 text-muted-foreground">{say(about)}</span></span>
    </button>
  );
  const title = "mb-1.5 text-xs font-semibold text-muted-foreground";
  return (
    <Popover open={open} onOpenChange={o => { setOpen(o); if (o) setSaid(null); }}>
      <PopoverTrigger asChild><Button size="sm" disabled={disabled} className="gap-1.5"><Download className="h-4 w-4" />{say("Save or share")}</Button></PopoverTrigger>
      <PopoverContent align="end" className="w-[min(34rem,calc(100vw-2rem))] space-y-3">
        <div><p className={title}>{say("Save as a file")}</p><div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">{FILES.map(tile)}</div></div>
        <div><p className={title}>{say("Send or copy")}</p><div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">{SENDS.filter(([h]) => h !== "share" || canShare()).map(tile)}</div></div>
        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg bg-muted/50 px-3 py-2 text-sm">
          <Switch checked={hide} onCheckedChange={setHide} /><span><span className="block font-medium leading-5">{say("Hide the amounts")}</span><span className="block text-[11px] leading-4 text-muted-foreground">{say("For a report others will see. Rates and counts stay.")}</span></span>
        </label>
        <p role="status" className={cn("min-h-4 text-xs", said?.bad ? "text-destructive" : "text-muted-foreground")}>{said?.text ?? say("What you filtered, sorted and opened is saved the same way.")}</p>
      </PopoverContent>
    </Popover>
  );
}
