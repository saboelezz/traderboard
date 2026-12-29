import { useEffect, type ReactNode } from "react";
import { Bitcoin, Euro } from "lucide-react";
import { SignedOut } from "@/components/SignedOut";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { COMPANY } from "@/lib/company";
import { enterExample } from "@/lib/example";
import { contactEmail } from "@/lib/runtime-config";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** What the landing page and "What you get" share. */
const base = import.meta.env.BASE_URL.replace(/\/$/, "");
export const wrap = "mx-auto w-full max-w-[84rem] px-5 sm:px-8";
export const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const big = "min-h-12 px-7 text-base";

/** Not for someone who joined already and waits for a place. */
export const Start = ({ className }: { className?: string }) => <SignedOut><Button asChild className={cn(big, className)}><a href={`${base}/sign-up`}>{say("Join the list")}</a></Button></SignedOut>;
/** Join the list, or walk through one of the two example accounts. For the dark parts of the page. */
export const StartOrLook = ({ className }: { className?: string }) => (
  <div className={cn("grid grid-cols-2 gap-3 sm:flex sm:flex-wrap", className)}>
    <Start className="max-sm:col-span-2" />
    <Button variant="outline" className={cn(big, "btn-clear max-sm:px-3")} onClick={() => enterExample()}><Bitcoin aria-hidden />{say("Crypto example")}</Button>
    <Button variant="outline" className={cn(big, "btn-clear max-sm:px-3")} onClick={() => enterExample("mt")}><Euro aria-hidden />{say("Forex example")}</Button>
  </div>
);
export const Heading = ({ children, className }: { children: ReactNode; className?: string }) => <h2 className={cn("max-w-[22ch] text-balance font-name text-4xl font-bold leading-[1.08] sm:text-5xl lg:text-6xl", className)}>{children}</h2>;
export const Lead = ({ children, className }: { children: ReactNode; className?: string }) => <p className={cn("mt-5 max-w-[56ch] text-lg leading-relaxed", className)}>{children}</p>;

/** The name of the page in the browser, and the part that the address asks for (#plans): it is not drawn yet when the browser looks for it. */
export function useFront(title: string) {
  useEffect(() => { document.title = title; return () => { document.title = "TraderBoard Beta"; }; }, [title]);
  useEffect(() => {
    const go = () => document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
    go();
    void document.fonts.ready.then(go); // the letters arrive a moment later and move the page
  }, []);
}

/** The last lines of the page. */
export function Foot() {
  return (
    <div className="bg-brand text-white">
      <div className={cn(wrap, "text-sm text-white/75")}><div className="space-y-5 border-t border-white/15 py-8">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <Logo size={28} className="text-brand-cream" />
          <nav className="flex flex-wrap gap-x-5">
            {[["what-you-get", say("What you get")], ["strategy-guide", say("Strategies")], ["library", say("Research library")], ["about", say("About")], ["privacy", say("Privacy")], ["terms", say("Terms")]].map(([to, label]) => <a key={to} href={`${base}/${to}`} className="inline-flex min-h-10 items-center hover:text-white hover:underline">{label}</a>)}
            {contactEmail && <a href={`mailto:${contactEmail}`} className="inline-flex min-h-10 items-center hover:text-white hover:underline">{say("Contact us")}</a>}
          </nav>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 text-xs leading-relaxed">
          <p>{say("TraderBoard describes your past trades. It is for education only and is not financial advice.")}</p>
          <p>© {new Date().getFullYear()} {COMPANY}</p>
        </div>
      </div></div>
    </div>
  );
}
