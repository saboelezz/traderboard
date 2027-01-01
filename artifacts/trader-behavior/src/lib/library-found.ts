import { use } from "react";
import { useI18n } from "./i18n";
import { firstLang } from "./languages";
import { inWords } from "./say";

/**
 * What each core study found (docs/RESEARCH_LIBRARY.md), in the reader's language, by its English line. Each language is a file of its own
 * in found/, and only the reader's is loaded; French and Portuguese have these lines among their sentences (inWords in say.ts).
 */
const OWN = ["ar", "tr", "es", "zh", "ru", "ko"];
const here: Record<string, Promise<Record<string, string>>> = {}, came: Partial<Record<string, Record<string, string>>> = {};
/** Null where there is nothing to wait for. */
export const bringFound = (lang: string): Promise<Record<string, string>> | null => (OWN.includes(lang) ? (here[lang] ??= import(`./found/${lang}.ts`).then(m => (came[lang] = m.default), () => ({}))) : null);
// They start to load with the page that needs them, not only once it is drawn.
void bringFound(firstLang());

/** The page around it waits until the lines are here (Suspense), and is drawn at once when they already are, as in research-text.ts. */
export function useFound(): (line: string) => string {
  const { lang } = useI18n(), coming = came[lang] ?? bringFound(lang), own = coming instanceof Promise ? use(coming) : coming;
  return line => own?.[line] ?? inWords(line);
}
