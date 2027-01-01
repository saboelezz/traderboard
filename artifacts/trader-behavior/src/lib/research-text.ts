import { use } from "react";
import { useI18n } from "./i18n";
import { firstLang } from "./languages";
import en, { type ResearchText } from "./research-en.ts";
import { inWords } from "./say";

/** The habits in the reader's language: what each one is, what studies found, and how TraderBoard checks it. Only that language is loaded, as in library-found.ts. */
const OWN = ["ar", "tr", "es", "zh", "ru", "ko"];
const here: Record<string, Promise<ResearchText>> = {}, came: Partial<Record<string, ResearchText>> = {};
/** Null where there is nothing to wait for. */
export const bringResearch = (lang: string): Promise<ResearchText> | null => (OWN.includes(lang) ? (here[lang] ??= import(`./research/${lang}.ts`).then(m => (came[lang] = m.default), () => en)) : null);
void bringResearch(firstLang());

/** The page around it waits until the texts are here (Suspense). Once they are, nothing stands in between: `use` alone would show the waiting sign for a moment even then. */
export function useResearchText(): ResearchText {
  const { lang } = useI18n(), own = came[lang] ?? bringResearch(lang);
  return own instanceof Promise ? use(own) : own ?? inWords(en);
}
