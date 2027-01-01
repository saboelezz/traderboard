import { useEffect, type ReactNode } from "react";
import { Bitcoin, Euro, Layers, type LucideIcon } from "lucide-react";
import { SignedOut } from "@/components/SignedOut";
import { LanguageLinks } from "@/components/Languages";
import { Logo } from "@/components/Logo";
import Subscribe from "@/components/Subscribe";
import { Button } from "@/components/ui/button";
import { linkTo } from "@/lib/address";
import { COMPANY } from "@/lib/company";
import { enterExample } from "@/lib/example";
import { canWrite } from "@/lib/runtime-config";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** What the landing page and "What you get" share. */
const base = import.meta.env.BASE_URL.replace(/\/$/, "");
export const wrap = "mx-auto w-full max-w-[84rem] px-5 sm:px-8";
export const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const big = "min-h-12 px-7 text-base";

/** Not for someone who joined already and waits for a place. */
export const Start = ({ className }: { className?: string }) => <SignedOut><Button asChild className={cn(big, className)}><a href={`${base}/sign-up`}>{say("Join the list")}</a></Button></SignedOut>;
/** The ways into the example accounts: coins, currencies, or one trader with both. */
export const Looks = ({ className, last }: { className: string; last?: string }) => (
  <>
    <Button variant="outline" className={className} onClick={() => enterExample()}><Bitcoin aria-hidden />{say("Crypto example")}</Button>
    <Button variant="outline" className={className} onClick={() => enterExample("mt")}><Euro aria-hidden />{say("Forex example")}</Button>
    <Button variant="outline" className={cn(className, last)} onClick={() => enterExample("both")}><Layers aria-hidden />{say("Both in one")}</Button>
  </>
);
/** Join the list, or walk through one of the examples. Made for the dark parts of the page; `light` for the others. `start`: where the first button does not stand, when it is already above. */
export const StartOrLook = ({ className, start, light }: { className?: string; start?: string; light?: boolean }) => (
  <div className={cn("grid grid-cols-2 gap-3 sm:flex sm:flex-wrap", className)}>
    <Start className={cn("max-sm:col-span-2", start)} />
    <Looks className={cn(big, !light && "btn-clear", "max-sm:px-3 max-[25rem]:gap-1.5 max-[25rem]:px-2 max-[25rem]:text-sm max-[22rem]:[&_svg]:hidden")} last="max-sm:col-span-2" />
  </div>
);
/** For a visitor who doesn't want to join yet: the newsletter, quietly under the big buttons at the end of a page. Never in a file of its own (lib/later): a blocker that stops a file called "Subscribe" would take the page with it. */
export const OrNews = ({ className }: { className?: string }) => (canWrite ? <SignedOut><div className={cn("max-w-xl border-t border-white/15 pt-6", className)}><Subscribe quiet /></div></SignedOut> : null);
export const Heading = ({ children, className }: { children: ReactNode; className?: string }) => <h2 className={cn("max-w-[22ch] text-balance font-name text-4xl font-bold leading-[1.08] sm:text-5xl lg:text-6xl", className)}>{children}</h2>;
export const Lead = ({ children, className }: { children: ReactNode; className?: string }) => <p className={cn("mt-5 max-w-[56ch] text-lg leading-relaxed", className)}>{children}</p>;

/** A heading over a few lines, each with its sign. */
export const Lines = ({ title, lines }: { title: string; lines: (readonly [LucideIcon, string])[] }) => (
  <div>
    <Heading className="lg:text-5xl">{title}</Heading>
    <ul className="mt-7 divide-y divide-brand/15 dark:divide-border">
      {lines.map(([Icon, text]) => <li key={text} className="flex min-h-[4.75rem] items-center gap-4 py-3 text-lg leading-snug"><Icon className="h-6 w-6 shrink-0" aria-hidden />{text}</li>)}
    </ul>
  </div>
);

/** The name of the page in the browser, the two lines that a search shows under it (`about`), and the part that the address asks for (#plans): it is not drawn yet when the browser looks for it. */
export function useFront(title: string, about: string) {
  useEffect(() => {
    const line = document.querySelector<HTMLMetaElement>('meta[name="description"]'), before = line?.content ?? "";
    document.title = title;
    if (line) line.content = about;
    return () => { document.title = "TraderBoard Beta"; if (line) line.content = before; };
  }, [title, about]);
  useEffect(() => {
    const go = () => document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
    go();
    void document.fonts.ready.then(go); // the letters arrive a moment later and move the page
  }, []);
}

/** The last lines of the page, as wide as the page itself. */
export function Foot({ className }: { className?: string }) {
  return (
    <div className="bg-brand text-white">
      <div className={cn(wrap, "text-sm text-white/75", className)}><div className="space-y-5 border-t border-white/15 py-8">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <Logo size={28} className="text-brand-cream" />
          <nav className="flex flex-wrap gap-x-5">
            {[["what-you-get", say("What you get")], ["habits", say("Trading habits")], ["strategy-guide", say("Trading strategies")], ["library", say("Research library")], ["about", say("About")], ...(canWrite ? [["newsletter", say("Newsletter")], ["contact", say("Contact us")]] : []), ["privacy", say("Privacy")], ["terms", say("Terms")]].map(([to, label]) => <a key={to} href={linkTo(`/${to}`)} className="inline-flex min-h-10 items-center hover:text-white hover:underline">{label}</a>)}
          </nav>
        </div>
        <LanguageLinks />
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 text-xs leading-relaxed">
          <p>{say("TraderBoard describes your past trades. It is for education only and is not financial advice.")}</p>
          <p>© {new Date().getFullYear()} {COMPANY}</p>
        </div>
      </div></div>
    </div>
  );
}
