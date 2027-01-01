import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Download, Link2 } from "lucide-react";
import { LINES } from "@/lib/lines";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

const base = import.meta.env.BASE_URL.replace(/\/$/, "");
const button = "inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-semibold transition-colors hover:bg-brand/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/10";
const arrow = cn(button, "w-11 justify-center border border-brand/40 px-0 dark:border-white/40");

/** Our lines as banners in one row to slide through. Each can be saved, or shared as a link that shows it. `first` stands in front. */
export function LineBanners({ first }: { first?: string }) {
  const row = useRef<HTMLUListElement>(null);
  const [copied, setCopied] = useState("");
  const slide = (by: 1 | -1) => {
    const el = row.current!, items = el.children as HTMLCollectionOf<HTMLElement>;
    el.scrollBy({ left: by * (items[1].offsetLeft - items[0].offsetLeft) });
  };
  const copy = (id: string) => {
    const link = `${location.origin}${base}/?line=${id}`;
    navigator.clipboard.writeText(link).then(() => setCopied(id), () => window.prompt(say("Copy link"), link));
  };
  return (
    <>
      <ul ref={row} className="mt-10 flex snap-x gap-6 overflow-x-auto px-[max(1.25rem,calc(50%-40rem))] pb-2 [scrollbar-width:none] [scroll-padding-inline:max(1.25rem,calc(50%-40rem))] motion-safe:scroll-smooth">
        {[...LINES].sort((a, b) => +(b.id === first) - +(a.id === first)).map(({ id, line }) => (
          <li key={id} className="w-[min(88%,52rem)] shrink-0 snap-start">
            <img src={`${base}/share/${id}.jpg`} alt={say(line)} width={2400} height={1260} loading="lazy" decoding="async" className="block h-auto w-full rounded-2xl" />
            <div className="mt-3 flex flex-wrap gap-1">
              <a href={`${base}/share/${id}.jpg`} download={`TraderBoard ${id}.jpg`} className={button}><Download className="h-4 w-4" aria-hidden />{say("Save the picture")}</a>
              <button type="button" onClick={() => copy(id)} className={button}>{copied === id ? <Check className="h-4 w-4" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}<span aria-live="polite">{copied === id ? say("Copied") : say("Copy link")}</span></button>
            </div>
          </li>
        ))}
      </ul>
      <div className="mx-auto mt-4 flex w-full max-w-[84rem] gap-3 px-5 sm:px-8">
        <button type="button" aria-label={say("Previous")} onClick={() => slide(-1)} className={arrow}><ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden /></button>
        <button type="button" aria-label={say("Next")} onClick={() => slide(1)} className={arrow}><ArrowRight className="h-5 w-5 rtl:rotate-180" aria-hidden /></button>
      </div>
    </>
  );
}
