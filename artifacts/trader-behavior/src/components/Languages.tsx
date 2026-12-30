import { useEffect, useRef, useState } from "react";
import { useUser } from "@clerk/react";
import { Check, ChevronDown } from "lucide-react";
import { inExample } from "@/lib/example";
import { sendJson } from "@/lib/get-json";
import { LANGS, useI18n, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** The languages, each by its short code and its own name, wherever one can be chosen: the site's own three first. */
const LANGUAGES = ([
  { code: "en", name: "English" },
  { code: "ar", name: "العربية" },
  { code: "tr", name: "Türkçe" },
  { code: "es", name: "Español" },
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

/** The language button of the top bar and of the pages before signing in. */
export function LanguageMenu() {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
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
        <div role="menu" className="absolute end-0 top-full z-50 mt-1 w-44 overflow-hidden rounded-lg border border-border bg-popover py-1 shadow-lg">
          {LANGUAGES.map(l => (
            <button key={l.code} type="button" role="menuitemradio" aria-checked={l.code === lang} onClick={() => { setLang(l.code); setOpen(false); }}
              className={cn("flex w-full items-center gap-2.5 px-3 py-2 max-md:py-2.5 text-sm transition-colors hover:bg-muted", l.code === "es" && "border-t border-border", l.code === lang ? "font-semibold text-foreground" : "text-foreground")}>
              <Name {...l} chosen={l.code === lang} />
              {l.code === lang && <Check className="ms-auto h-3.5 w-3.5 text-primary" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** All of them side by side, for the Settings page and the first steps of a new account. */
export function LanguageButtons({ label }: { label: string }) {
  const { lang, setLang } = useI18n();
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {LANGUAGES.map(l => (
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
