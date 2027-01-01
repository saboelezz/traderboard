import { useEffect, useState } from "react";
import { SignedOut } from "@/components/SignedOut";
import { Menu, X } from "lucide-react";
import { LanguageMenu } from "@/components/Languages";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { linkTo } from "@/lib/address";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

const base = import.meta.env.BASE_URL.replace(/\/$/, "");
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

/** The top line of the landing page and of "What you get". It stays while the page moves, and lies clear over the blue first part. */
export function HeroTop() {
  const [open, setOpen] = useState(false), [past, setPast] = useState(false);
  useEffect(() => {
    const scrolled = () => setPast(scrollY > 8), esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    scrolled();
    addEventListener("scroll", scrolled, { passive: true }); addEventListener("keydown", esc);
    return () => { removeEventListener("scroll", scrolled); removeEventListener("keydown", esc); };
  }, []);
  const links = [[linkTo("/what-you-get"), say("What you get")], [linkTo("/#first-moves"), say("New to trading?")], [linkTo("/#plans"), say("Plans")], [linkTo("/#questions"), say("Questions")]];
  return (
    <header className={cn("landing-top dark sticky top-0 z-40 text-white transition-colors duration-300", past || open ? "bg-brand" : "bg-transparent")}>
      <div className="mx-auto flex h-[4.75rem] w-full max-w-[84rem] items-center gap-2 px-5 sm:gap-3 sm:px-8">
        <Logo size={42} className="text-brand-cream max-sm:text-[26px]!" />
        <nav aria-label={say("On this page")} className="mx-auto hidden items-center xl:flex">
          {links.map(([to, name]) => <a key={to} href={to} className={cn("inline-flex min-h-11 items-center rounded-full px-4 font-semibold text-white/85 transition-colors hover:text-white", focus)}>{name}</a>)}
        </nav>
        <div className="flex items-center gap-1 max-xl:ms-auto sm:gap-3">
          <LanguageMenu />
          <SignedOut>
          {/* In some languages these words are long: on a narrow tablet they stand in the menu. */}
          <a href={`${base}/sign-in`} className={cn("hidden min-h-11 items-center whitespace-nowrap rounded-full px-3 font-semibold hover:underline min-[51rem]:inline-flex", focus)}>{say("Sign in")}</a>
          <Button asChild className="min-h-11 px-5 max-sm:hidden"><a href={`${base}/sign-up`}>{say("Join the list")}</a></Button>
          </SignedOut>
          <button type="button" aria-expanded={open} aria-controls="top-menu" aria-label={say("Menu")} onClick={() => setOpen(!open)} className={cn("inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/40 xl:hidden", focus)}>{open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}</button>
        </div>
      </div>
      {open && (
        <nav id="top-menu" aria-label={say("Menu")} className="absolute inset-x-0 top-full bg-brand px-5 pb-6 shadow-2xl sm:px-8 xl:hidden">
          <ul className="divide-y divide-white/15 border-t border-white/15">
            {links.map(([to, name]) => <li key={to}><a href={to} onClick={() => setOpen(false)} className={cn("flex min-h-14 items-center text-lg font-semibold", focus)}>{name}</a></li>)}
            <SignedOut><li><a href={`${base}/sign-in`} className={cn("flex min-h-14 items-center text-lg font-semibold", focus)}>{say("Sign in")}</a></li></SignedOut>
          </ul>
          <SignedOut><Button asChild className="mt-4 min-h-12 w-full text-base"><a href={`${base}/sign-up`}>{say("Join the list")}</a></Button></SignedOut>
        </nav>
      )}
    </header>
  );
}
