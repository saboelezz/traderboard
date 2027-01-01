/**
 * Page text by sentence: say("Next trade") gives that sentence in the reader's language, and the
 * English itself when no translation exists. {name} marks a value to fill in.
 * Translations are in lib/phrases/<language>.ts, keyed by the English sentence.
 * The language is set by I18nProvider, which redraws the whole page when it changes.
 */
import { fenceAmounts, signedAmt, veiled } from "./currency.ts";

/** English is the key itself, except where one of a thing reads differently from many. */
const en: Record<string, string> = {
  "{n} trades": "[n|# trade|# trades]", "{n} lots": "[n|# lot|# lots]", "{n} days": "[n|# day|# days]", "{n} times": "[n|# time|# times]", "{n} invites left": "[n|# invite left|# invites left]", "{n} new comments": "[n|# new comment|# new comments]",
  "{n} days ago": "[n|# day ago|# days ago]", "{n} weeks ago": "[n|# week ago|# weeks ago]", "In {n} places": "In [n|# place|# places]",
  "The table follows what you chose: {n} trades.": "The table follows what you chose: [n|# trade|# trades].",
};
const PHRASES: Record<string, Record<string, string>> = { en };
/** What a language says beside its sentences: the shared texts of lib/i18n.tsx and the word list of lib/glossary.ts. */
const OTHERS: Record<string, { shared?: object; glossary?: object }> = {};
export const othersIn = (lang: string) => OTHERS[lang] ?? {};
/** The languages that are here with everything they say. */
const whole = new Set(["en"]);
let all = false, habits = false;
/**
 * Brings the texts of one language (lib/words), so each visitor downloads only their own. Call it before setSayLang.
 * The pages that visitors see first say a quarter of it, so at first only that part comes (frontWords in scripts/first-load.ts).
 * The first call with `everything`, for any other page, brings the rest, and from then on every language comes whole.
 * The habit pages say a little more than that first part. They ask for it themselves (loadHabitWords), and from then on it comes along.
 */
export const loadLang = async (lang: string, everything = all): Promise<void> => {
  all = everything;
  if (whole.has(lang) || (!everything && OTHERS[lang])) return;
  const [{ phrases, ...others }] = await Promise.all([everything ? import(`./words/${lang}.ts`) : import(`./words/${lang}.ts?front`), !everything && habits && loadHabitWords(lang)]);
  if (!everything && OTHERS[lang]) return; // the whole came first
  PHRASES[lang] = { ...PHRASES[lang], ...phrases };
  OTHERS[lang] = others;
  if (everything) whole.add(lang);
};
export const loadHabitWords = async (lang: string): Promise<void> => {
  habits = true;
  if (!whole.has(lang)) PHRASES[lang] = { ...(await import(`./words/${lang}.ts?habits`)).phrases, ...PHRASES[lang] };
};
let current = "en";
export const setSayLang = (lang: string): void => { current = lang; fenceAmounts(lang === "ar"); };
/**
 * French and Portuguese have no part of their own in the page dictionaries (lib/*-text.ts), the menu and the word list:
 * their phrases file holds all of it, so nobody else downloads it. This reads an English text, or a whole dictionary, from there.
 */
const made = new WeakMap<object, { from: unknown; text: unknown }>();
export function inWords<T>(text: T): T {
  if (typeof text === "string") return (PHRASES[current]?.[text] ?? text) as T;
  if (!text || typeof text !== "object") return text;
  const known = made.get(text), from = PHRASES[current];
  if (known && known.from === from) return known.text as T;
  const said = Array.isArray(text) ? text.map(inWords) : Object.fromEntries(Object.entries(text).map(([k, v]) => [k, inWords(v)]));
  made.set(text, { from, text: said });
  return said as T;
}

/** Someone who trades only on MetaTrader reads "pair" where the pages say "coin" (lib/pair-words.ts). */
let pairs = false;
export const setPairWords = (on: boolean): void => { pairs = on; };
/** Where a MetaTrader customer's balance comes from, for the places that ask others to connect an exchange. Null for everyone else. */
export const withoutBalance = (): string | null => (pairs ? say("Your balance and deposits come from your MetaTrader report. Send it again with All History chosen, and they appear here.") : null);
/** "parite" takes the same vowels as "coin", so in Turkish only the joining letter changes: coine, pariteye. */
const ENDINGS: Record<string, string> = { in: "nin", inin: "sinin", i: "yi", e: "ye", le: "yle" };
/** A {blank} keeps its name. Arabic stays as it is: its word for a coin, عملة, is also the word for a currency. */
export const worded = (text: string): string => (!pairs ? text : /^((USD )?(futures|vadeli|선물)|(ال)?عقود (ال)?آجلة( بالدولار)?|futuros( en USD)?|(USD-)?фьючерсы|(U 本位)?合约)$/i.test(text) ? "CFD"
  : current === "en" ? text.replace(/coin prices/g, "market prices").replace(/(?<![{[]|Dollar )\b([Cc])oin(s?)\b/g, (_, c: string, s: string) => `${c === "C" ? "P" : "p"}air${s}`)
  : current === "tr" ? text.replace(/coin fiyatları/g, "piyasa fiyatları").replace(/(?<![{[]|Dolar )\b([Cc])oin([a-z]*)/g, (_, c: string, end: string) => `${c === "C" ? "P" : "p"}arite${ENDINGS[end] ?? end}`)
  : text);

/** A touch screen has no mouse and no Ctrl key, so these sentences are said another way there. A tap adds to what is chosen (lib/adds.ts). */
export const TOUCH: Record<string, string> = {
  "Click any bar, coin or habit. Everything else follows. Hold Ctrl to choose several.": "Tap any bar, coin or habit. Everything else follows. Tap more to add them.",
  "Click any bar or habit and the rest follows. Hold Ctrl to choose several.": "Tap any bar or habit and the rest follows. Tap more to add them.",
  "Click to filter. Hold Ctrl to add.": "Tap to filter. Tap more to add them.",
  "Click to filter, hold Ctrl to compare. Double-click to zoom in.": "Tap to filter. Tap more to add them.",
  "Click to filter, hold Ctrl to compare. Double-click to open its report.": "Tap to filter. Tap more to add them.",
  "Click to filter, or drag across several.": "Tap to filter. Tap more to add them.",
  "Click to filter, or drag across several. Double-click to open the day.": "Tap to filter. Tap more to add them.",
  "Click to filter, or drag across several. Double-click to zoom in.": "Tap to filter. Tap more to add them.",
  "Drag across the chart to zoom in. Double-click to go back.": "Drag across the chart to zoom in. Double-tap to go back.",
  "K stands for thousands and M for millions; rest the mouse on one to see the full amount. The scale beside a chart stays short. Coins and gold keep their own decimals.": "K stands for thousands and M for millions. The scale beside a chart stays short. Coins and gold keep their own decimals.",
  "Under the mouse": "When you touch them",
};

type Vars = Record<string, string | number>;

/**
 * Words that change with a number: "[n|# сделка|# сделки|# сделок]", where # is the number itself.
 * Arabic has four forms (1, 2, 3 to 10, 11 and more), Russian three, English, Spanish, French and Portuguese two. The last one also serves every other number. Turkish and the Asian languages need one.
 */
const FORMS: Record<string, Partial<Record<Intl.LDMLPluralRule, number>>> = { en: { one: 0 }, ar: { one: 0, two: 1, few: 2 }, ru: { one: 0, few: 1, other: 1 }, es: { one: 0 }, fr: { one: 0 }, pt: { one: 0 } };
/** Picks the form of each counted word. The number itself stays a {blank}, to be filled in after this. */
export const withForms = (text: string, valueOf: (k: string) => string | number | undefined): string => text.replace(/\[(\w+)\|([^\]]+)\]/g, (_, k: string, words: string) => {
  const kind = new Intl.PluralRules(current).select(Number(String(valueOf(k) ?? "").replace(/[^\d.]/g, "")));
  const forms = words.split("|"), at = FORMS[current]?.[kind];
  // Arabic: "15 يومًا", but "100 يوم".
  const word = at == null ? forms[forms.length - 1].replace(kind === "many" ? "" : /\u064b\u0627(?= |$)/, "") : forms[at];
  return word.replace("#", `{${k}}`);
});
/** An Arabic sentence that opens with a number or a Latin word still has to read right to left. */
export const directed = (text: string): string => (current === "ar" && /^[^\u0600-\u06ff]+[\u0600-\u06ff]/.test(text) ? "\u200f" + text : text);
/** Puts the values in place. A value that ends in a dot itself ("6 окт.") closes the sentence with that one dot. */
const place = (text: string, valueOf: (k: string) => string | undefined): string =>
  text.replace(/\{(\w+)\}(\.(?!\.))?/g, (all, k: string, dot = "") => { const v = valueOf(k); return v === undefined ? all : dot && v.endsWith(".") ? v : v + dot; });
/** A sentence of the page dictionaries (lib/*-text.ts) with its values in place. */
export const fill = (text: string, vars: Vars = {}): string => directed(place(withForms(worded(text), k => vars[k]), k => String(vars[k] ?? "")));

export function say(text: string, vars?: Vars): string {
  if (TOUCH[text] && globalThis.matchMedia?.("(hover: none)").matches) text = TOUCH[text];
  const found = worded(PHRASES[current]?.[text] ?? text);
  return directed(vars ? place(withForms(found, k => vars[k]), k => (k in vars ? String(vars[k]) : undefined)) : found);
}

/** A value the server sends as a sentence with its numbers apart, so it can be read in any language. */
export type Said = string | { t: string; v?: Record<string, string | number | { amount: number }> };
export const sayIt = (s: Said, money: (n: number) => string = signedAmt): string => veiled(typeof s === "string" ? say(s) : say(s.t, s.v && Object.fromEntries(Object.entries(s.v).map(([k, v]) => [k, typeof v === "object" ? money(v.amount) : v]))));

/** Words in a row, with the comma of the reader's language. */
export const listed = (words: string[]): string => words.join(current === "ar" ? "، " : current === "zh" ? "、" : ", ");

/** The reader's locale for dates, always with 0-9 digits and the common calendar. */
export const locale = (): string => `${current}-u-ca-gregory-nu-latn`;
/** Arabic writes its ready-made dates in figures only (24/12/2026); with the month's name they read faster and match the rest. */
const named = ({ dateStyle, timeStyle, ...o }: Intl.DateTimeFormatOptions): Intl.DateTimeFormatOptions =>
  current !== "ar" || !dateStyle ? { ...o, dateStyle, timeStyle }
    : { ...o, day: "numeric", month: "short", year: "numeric", ...(timeStyle && { hour: "numeric", minute: "2-digit" }), ...(timeStyle === "medium" && { second: "2-digit" }) };
/** Russian adds "г." to every year, which reads as clutter in short dates. */
export const shortYear = (text: string): string => (current === "ru" ? text.replace(/[\s\u00a0\u202f]г\./g, "") : text);
/** Clock times are written 18:38 in every language, as the exchanges write them. */
export const when = (d: Date | string | number, o: Intl.DateTimeFormatOptions): string =>
  shortYear(new Intl.DateTimeFormat(locale(), { ...named(o), ...((o.hour || o.timeStyle) && { hourCycle: "h23" }) }).format(new Date(d)));

/** 86% in most languages, %86 in Turkish, 86 % in French. */
export const percent = (n: string | number): string => (current === "tr" ? `%${n}` : current === "fr" ? `${n}\u00a0%` : `${n}%`);

/** "just now", "35 min ago", "3 h ago", "2 days ago" */
export function ago(time: string | number | Date): string {
  const m = Math.max(0, Math.floor((Date.now() - new Date(time).getTime()) / 60_000));
  if (m < 1) return say("just now");
  if (m < 60) return say("{n} min ago", { n: m });
  if (m < 2880) return say("{n} h ago", { n: Math.floor(m / 60) });
  return say("{n} days ago", { n: Math.floor(m / 1440) });
}

/** "35 min", "2 h 5 min", "3 d 4 h" */
export function spanText(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return say("{m} min", { m });
  if (m < 1440) return m % 60 ? say("{h} h {m} min", { h: Math.floor(m / 60), m: m % 60 }) : say("{h} h", { h: m / 60 });
  const h = Math.floor((m % 1440) / 60), d = Math.floor(m / 1440);
  return h ? say("{d} d {h} h", { d, h }) : say("{d} d", { d });
}
