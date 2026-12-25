/**
 * Page text by sentence: say("Next trade") gives that sentence in the reader's language, and the
 * English itself when no translation exists. {name} marks a value to fill in.
 * Translations are in lib/phrases/<language>.ts, keyed by the English sentence.
 * The language is set by I18nProvider, which redraws the whole page when it changes.
 */
import { fenceAmounts, signedAmt, veiled } from "./currency.ts";
import ar from "./phrases/ar.ts";
import es from "./phrases/es.ts";
import ko from "./phrases/ko.ts";
import ru from "./phrases/ru.ts";
import tr from "./phrases/tr.ts";
import zh from "./phrases/zh.ts";

/** English is the key itself, except where one of a thing reads differently from many. */
const en: Record<string, string> = {
  "{n} trades": "[n|# trade|# trades]", "{n} days": "[n|# day|# days]", "{n} times": "[n|# time|# times]", "{n} new comments": "[n|# new comment|# new comments]",
  "{n} days ago": "[n|# day ago|# days ago]", "{n} weeks ago": "[n|# week ago|# weeks ago]", "In {n} places": "In [n|# place|# places]",
  "The table follows what you chose: {n} trades.": "The table follows what you chose: [n|# trade|# trades].",
};
const PHRASES: Record<string, Record<string, string>> = { en, ar, es, ko, ru, tr, zh };
let current = "en";
export const setSayLang = (lang: string): void => { current = lang; fenceAmounts(lang === "ar"); };

type Vars = Record<string, string | number>;

/**
 * Words that change with a number: "[n|# сделка|# сделки|# сделок]", where # is the number itself.
 * Arabic has four forms (1, 2, 3 to 10, 11 and more), Russian three, English and Spanish two. The last one also serves every other number. Turkish and the Asian languages need one.
 */
const FORMS: Record<string, Partial<Record<Intl.LDMLPluralRule, number>>> = { en: { one: 0 }, ar: { one: 0, two: 1, few: 2 }, ru: { one: 0, few: 1, other: 1 }, es: { one: 0 } };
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
export const fill = (text: string, vars: Vars = {}): string => directed(place(withForms(text, k => vars[k]), k => String(vars[k] ?? "")));

export function say(text: string, vars?: Vars): string {
  const found = PHRASES[current]?.[text] ?? text;
  return directed(vars ? place(withForms(found, k => vars[k]), k => (k in vars ? String(vars[k]) : undefined)) : found);
}

/** A value the server sends as a sentence with its numbers apart, so it can be read in any language. */
export type Said = string | { t: string; v?: Record<string, string | number | { amount: number }> };
export const sayIt = (s: Said): string => veiled(typeof s === "string" ? say(s) : say(s.t, s.v && Object.fromEntries(Object.entries(s.v).map(([k, v]) => [k, typeof v === "object" ? signedAmt(v.amount) : v]))));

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

/** 86% in most languages, %86 in Turkish. */
export const percent = (n: string | number): string => (current === "tr" ? `%${n}` : `${n}%`);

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
