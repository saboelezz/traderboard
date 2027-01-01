import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useUser } from "@clerk/react";
import { Check, ChevronDown } from "lucide-react";
import { thisPage } from "@/lib/address";
import { inExample } from "@/lib/example";
import { sendJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { COUNTRIES, countryNow, LANGS, languagesOf, type Lang } from "@/lib/languages";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** The languages, each by its short code and its own name, wherever one can be chosen: the site's own three first. */
const LANGUAGES = ([
  { code: "en", name: "English" },
  { code: "ar", name: "العربية" },
  { code: "tr", name: "Türkçe" },
  { code: "es", name: "Español" },
  { code: "pt", name: "Português (Brasil)" },
  { code: "fr", name: "Français" },
  { code: "zh", name: "中文" },
  { code: "ru", name: "Русский" },
  { code: "ko", name: "한국어" },
] as { code: Lang; name: string }[]).filter(l => LANGS.includes(l.code));

function Name({ code, name, chosen, inBar }: { code: Lang; name: string; chosen: boolean; /** On a phone the bar has room for the code only. */ inBar?: boolean }) {
  return (
    <>
      <span dir="ltr" lang="en" className={cn("inline-flex h-5 w-7 shrink-0 items-center justify-center rounded border text-[0.65rem] font-semibold",
        chosen ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground")}>{code.toUpperCase()}</span>
      <span lang={code} className={cn("whitespace-nowrap", inBar && "max-md:sr-only")}>{name}</span>
    </>
  );
}

/** The visitor's country, and its languages before the others: the right ones come first and nobody is left without theirs. */
function useCountry() {
  const [country, setCountry] = useState(countryNow);
  const spoken = languagesOf(country).map(c => LANGUAGES.find(l => l.code === c)!);
  const choose = (c: string) => { localStorage.setItem("tb_country", c); setCountry(c); };
  return { country, choose, spoken, others: LANGUAGES.filter(l => !spoken.includes(l)) };
}

/** Every country, named in the reader's language. */
function CountrySelect({ country, choose, className }: { country: string | null; choose: (c: string) => void; className?: string }) {
  const { lang } = useI18n();
  const names = useMemo(() => {
    const name = new Intl.DisplayNames([lang], { type: "region" });
    return COUNTRIES.map(code => ({ code, name: name.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name, lang));
  }, [lang]);
  return (
    <label className={cn("block text-xs text-muted-foreground", className)}>
      {say("Your country")}
      <select value={country ?? ""} onChange={e => choose(e.target.value)} className="mt-1 block h-9 max-md:h-10 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground">
        {!country && <option value="" disabled>{say("Choose your country")}</option>}
        {names.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
      </select>
    </label>
  );
}

/** The language button of the top bar and of the pages before signing in. */
export function LanguageMenu() {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const { country, choose, spoken, others } = useCountry();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const now = LANGUAGES.find(l => l.code === lang)!;
  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={`${t("settings.language")}: ${now.name}`} onClick={() => setOpen(o => !o)}
        className="flex h-8 max-md:h-10 items-center gap-1.5 rounded-md px-2 text-xs text-foreground transition-colors hover:bg-muted">
        <Name {...now} chosen={false} inBar />
        <ChevronDown className={cn("h-3 w-3 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute end-0 top-full z-50 mt-1 max-h-[80vh] w-60 overflow-y-auto rounded-lg border border-border bg-popover py-1 shadow-lg">
          <CountrySelect country={country} choose={choose} className="px-3 pb-2.5 pt-1.5" />
          <div role="menu" className="border-t border-border">
            {[...spoken, ...others].map(l => (
              <Fragment key={l.code}>
                {l === others[0] && <p role="presentation" className="border-t border-border px-3 pb-1 pt-2 text-xs text-muted-foreground">{say("More languages")}</p>}
                <button type="button" role="menuitemradio" aria-checked={l.code === lang} onClick={() => { setLang(l.code); setOpen(false); }}
                  className={cn("flex w-full items-center gap-2.5 px-3 py-2 max-md:py-2.5 text-sm text-foreground transition-colors hover:bg-muted", l.code === lang && "font-semibold")}>
                  <Name {...l} chosen={l.code === lang} />
                  {l.code === lang && <Check className="ms-auto h-3.5 w-3.5 text-primary" />}
                </button>
              </Fragment>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** This page in each language, as links at the end of it: a search follows them to all its addresses, and whoever landed in the wrong language finds theirs. */
export function LanguageLinks() {
  const { lang, t } = useI18n();
  return (
    <nav aria-label={t("settings.language")} className="flex flex-wrap gap-x-5">
      {LANGUAGES.map(l => <a key={l.code} href={thisPage(l.code)} hrefLang={l.code} lang={l.code} aria-current={l.code === lang || undefined} onClick={() => localStorage.setItem("tb_lang", l.code)} className="inline-flex min-h-10 items-center hover:text-white hover:underline aria-[current]:font-semibold aria-[current]:text-white">{l.name}</a>)}
    </nav>
  );
}

/** All of them side by side, those of the country first, for the Settings page and the first steps of a new account. */
export function LanguageButtons({ label }: { label: string }) {
  const { lang, setLang } = useI18n();
  const { country, choose, spoken, others } = useCountry();
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      <CountrySelect country={country} choose={choose} className="mb-1 w-full [&>select]:max-w-xs" />
      {[...spoken, ...others].map(l => (
        <button key={l.code} type="button" aria-pressed={lang === l.code} onClick={() => setLang(l.code)}
          className={cn("flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm transition-colors",
            lang === l.code ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
          <Name {...l} chosen={lang === l.code} />
        </button>
      ))}
    </div>
  );
}

/** Tells the server which language was chosen, wherever that was, because phone alerts are written there. */
export function useSavedLanguage() {
  const { lang } = useI18n();
  const { user } = useUser();
  const now = user && !inExample ? `${user.id}:${lang}` : null;
  useEffect(() => {
    if (!now || localStorage.getItem("tb_lang_saved") === now) return;
    sendJson("/api/settings", "PUT", { language: lang }).then(() => localStorage.setItem("tb_lang_saved", now), () => { /* asked again on the next visit */ });
  }, [now, lang]);
}
