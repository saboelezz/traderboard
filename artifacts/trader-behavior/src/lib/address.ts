import { langOf, type Lang } from "./languages.ts";

/**
 * The open pages have an address in every language, so that searches and shared links can show them in it: /ar, /ar/library. English has the
 * address without one, and that still opens in the reader's own choice, like everything behind the sign-in. What is read there before any
 * script runs comes from scripts/heads.ts.
 */

/** The pages everyone may open, by the first part of their address (OpenPages in App.tsx). Under /habits each habit has a page of its own (lib/habits.ts). */
export const OPEN_PAGES = ["", "what-you-get", "habits", "strategy-guide", "library", "about", "newsletter", "contact", "privacy", "terms"];

/** "/library" in Arabic is "/ar/library", and "/#plans" is "/ar#plans". */
export const pathIn = (lang: Lang | null, to: string): string => (lang && lang !== "en" ? `/${lang}${to.replace(/^\/(?=$|#)/, "")}` : to);

const home = () => import.meta.env.BASE_URL.slice(0, -1);
const path = () => window.location.pathname.slice(home().length);
/** The language that this address names. It stays the same for as long as the page stands: another language is another address (setLang in i18n.tsx). */
export const langHere = (): Lang | null => langOf(path());
/** The way to an open page, in the language that this address names. */
export const linkTo = (to: string): string => home() + pathIn(langHere(), to);
/** This same page in another language, or with null at the address that names none. */
export const thisPage = (lang: Lang | null): string => home() + pathIn(lang, path().slice(langHere() ? 3 : 0) || "/");
