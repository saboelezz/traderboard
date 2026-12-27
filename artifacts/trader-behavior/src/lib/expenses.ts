import { readAmount } from "./read-amount.ts";
import type { Sheet } from "./sheet.ts";

/**
 * What the customer pays to run their trading (api-python/traderboard/expenses.py): the lists to choose from, and how rows of
 * their own spreadsheet become expenses. Names are English and shown with say().
 */
export const CATEGORIES = {
  subscriptions: "Subscriptions", data: "Market data", hardware: "Hardware", education: "Education", office: "Internet and office",
  services: "Services", taxes: "Taxes and licenses", other: "Other",
} as const;
export type Category = keyof typeof CATEGORIES;
export const REPEATS = { once: "Once", weekly: "Every week", monthly: "Every month", quarterly: "Every 3 months", yearly: "Every year" } as const;
export type Repeats = keyof typeof REPEATS;
/** How often it is paid in a month, on average. */
export const A_MONTH: Record<Repeats, number> = { once: 0, weekly: 365.25 / 12 / 7, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };

/** `amount` is in dollars, each time it is paid; `each` and `total` (all payments up to today) are in the currency on screen. */
export interface Expense { id: number; name: string; category: Category; amount: number; repeats: Repeats; from: string; until: string | null; note: string | null; each: number; times: number; total: number; next: string | null }
export interface Payment { id: number; day: string; amount: number }
export interface Expenses { today: string; most: number; items: Expense[]; paid: Payment[] }

/** One line of the sheet as it is typed. */
export interface Draft { name: string; category: Category; amount: string; repeats: Repeats | ""; from: string; until: string; note: string }
export const blank = (today: string): Draft => ({ name: "", category: "subscriptions", amount: "", repeats: "monthly", from: today, until: "", note: "" });
export const isBlank = (d: Draft) => !d.name.trim() && !d.amount.trim() && !d.note.trim();
export const draftOf = (e: Expense): Draft => ({ name: e.name, category: e.category, amount: String(e.amount), repeats: e.repeats, from: e.from, until: e.until ?? "", note: e.note ?? "" });

const DAY = /^\d{4}-\d\d-\d\d$/, ms = (day: string) => Date.parse(day + "T00:00:00Z");
/** The boxes that can't be saved as they are, by the rules of expenses.py. */
export function wrongIn(d: Draft, today: string): (keyof Draft)[] {
  const amount = readAmount(d.amount), starts = DAY.test(d.from) && d.from >= "2009-01-01" && ms(d.from) <= ms(today) + 366 * 86_400_000;
  return ([
    ["name", !!d.name.trim() && d.name.trim().length <= 80], ["amount", amount != null && amount > 0 && amount <= 1e9], ["repeats", !!d.repeats], ["from", starts],
    ["until", !d.until || d.repeats === "once" || (DAY.test(d.until) && (!starts || d.until >= d.from))], ["note", d.note.trim().length <= 300],
  ] as const).filter(([, fine]) => !fine).map(([k]) => k);
}
export const toSave = (d: Draft) => ({ name: d.name.trim(), category: d.category, amount: readAmount(d.amount)!, repeats: d.repeats, from: d.from, until: d.repeats !== "once" && d.until ? d.until : null, note: d.note.trim() || null });

// ---- The customer's own spreadsheet ----

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const dayOf = (y: number, m: number, d: number): string => {
  const t = new Date(Date.UTC(y < 100 ? 2000 + y : y, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : "";
};
const SHORT = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d\d)\b/;
/** A date as spreadsheets write it, or "" when it is none. `dayFirst` settles 5/6/2026. */
export function readDay(text: string, dayFirst = true, shift = 0): string {
  const s = text.trim();
  let m: RegExpMatchArray | null;
  if (/^\d{5}(\.\d+)?$/.test(s) && Number(s) >= 30_000 && Number(s) < 80_000) return new Date((Math.floor(Number(s)) + shift - 25_569) * 86_400_000).toISOString().slice(0, 10);
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/))) return dayOf(+m[1], +m[2], +m[3]);
  if ((m = s.match(SHORT))) return dayFirst ? dayOf(+m[3], +m[2], +m[1]) : dayOf(+m[3], +m[1], +m[2]);
  const named = (word: string) => MONTHS.indexOf(word.slice(0, 3).toLowerCase()) + 1;
  if ((m = s.match(/^(\d{1,2})[-/. ]+([A-Za-z]{3,})[-/., ]+(\d{4}|\d\d)\b/)) && named(m[2])) return dayOf(+m[3], named(m[2]), +m[1]);
  if ((m = s.match(/^([A-Za-z]{3,})[. ]+(\d{1,2})(?:st|nd|rd|th)?,? +(\d{4})\b/)) && named(m[1])) return dayOf(+m[3], named(m[1]), +m[2]);
  return "";
}
/** Which way round 5/6/2026 is meant in these texts: true for the day first, null when none of them tells. */
function order(texts: string[]): boolean | null | undefined {
  const pairs = texts.flatMap(t => { const m = t.trim().match(SHORT); return m ? [[+m[1], +m[2]]] : []; });
  return pairs.some(([a]) => a > 12) ? true : pairs.some(([, b]) => b > 12) ? false : pairs.some(([a, b]) => a !== b) ? null : undefined;
}

const KIND: [Category, RegExp][] = [
  ["data", /data|feed|news|signal|research/], ["taxes", /tax|licen[cs]e|zakat/], ["education", /course|book|educat|train|mentor|lesson|webinar/],
  ["hardware", /hardware|computer|laptop|screen|monitor|phone|mouse|keyboard|tablet|desk\b|chair/], ["services", /server|vps|hosting|accountant|lawyer|legal|consult|service/],
  ["office", /internet|office|rent|electric|wifi|mobile plan/], ["subscriptions", /subscri|software|\bapp\b|tool|saas|chart|membership|plan\b/],
];
const kindOf = (text: string): Category | null => {
  const s = text.trim().toLowerCase(), own = (Object.keys(CATEGORIES) as Category[]).find(k => k === s || CATEGORIES[k].toLowerCase() === s);
  return !s ? null : own ?? KIND.find(([, words]) => words.test(s))?.[0] ?? null;
};
/** "" is what nobody can tell, so the customer chooses. */
export function readRepeats(text: string): Repeats | "" {
  const s = text.trim().toLowerCase();
  if (!s || /^(no|none|never|-)$|once|one[- ]?(time|off)|single/.test(s)) return "once";
  if (/quarter|(3|three)[- ]months?/.test(s)) return "quarterly";
  if (/^(every |1 |one |per |a )*month(ly)?$|\/ ?mo(nth)?$/.test(s)) return "monthly";
  if (/^(every |1 |one |per |a )*(year(ly)?|annual(ly)?)$|(12|twelve)[- ]months?/.test(s)) return "yearly";
  return /^(every |1 |one |per |a )*week(ly)?$/.test(s) ? "weekly" : "";
}
/** Dollars without their sign. Any other currency's sign stays, so the amount is not taken for dollars. */
const cleaned = (text: string) => text.replace(/US\$|\$|\bUSD[T]?\b/gi, "").replace(/^\s*[-−(]\s*|\)\s*$/g, "").trim();

/** Each heading goes to the first of these it fits, so "First paid" is a date and "Paid" an amount. */
const HEADINGS: [keyof Draft, RegExp][] = [
  ["until", /until|\bend|last day|cancel|expir|stop/], ["from", /date|first|start|from|since|\bday\b/], ["repeats", /repeat|every|frequen|billing|period|cycle|recurr|interval|renew/],
  ["category", /categor|type|kind|group/], ["note", /note|comment|memo|remark/], ["amount", /amount|price|cost|paid|total|value|fee|usd|\$/], ["name", /name|expense|item|descri|service|product|vendor|merchant|title|what|subscription/],
];
type Places = Partial<Record<keyof Draft, number>>;
function headings(row: string[]): Places | null {
  const at: Places = {};
  for (const [field, words] of HEADINGS) {
    const i = row.findIndex((h, n) => !Object.values(at).includes(n) && h.length <= 40 && words.test(h.toLowerCase()));
    if (i >= 0) at[field] = i;
  }
  return at.name != null && at.amount != null ? at : null;
}
/** Without headings: the first text is the name, the first number the amount and the first date the day. */
function guessed(row: string[], shift: number): Places | null {
  const at: Places = {};
  row.forEach((c, i) => {
    if (!c) return;
    if (readDay(c, true, shift) || readDay(c, false, shift)) at.from ??= i;
    else if (readAmount(cleaned(c))) at.amount ??= i;
    else if (at.name == null) at.name = i;
    else if (at.repeats == null && readRepeats(c)) at.repeats = i;
  });
  return at.name != null && at.amount != null ? at : null;
}

/** The expenses in a sheet, to look over before they are saved. `unsure`: its dates can be read two ways. Null: no names with amounts were found. */
export function draftsFrom({ rows, shift }: Sheet, dayFirst?: boolean): { drafts: Draft[]; unsure: boolean; dayFirst: boolean } | null {
  let top = rows.findIndex((r, i) => i < 15 && headings(r)), at = top >= 0 ? headings(rows[top]) : null;
  if (!at) { top = rows.findIndex((r, i) => i < 15 && guessed(r, shift)) - 1; at = top >= -1 && rows[top + 1] ? guessed(rows[top + 1], shift) : null; }
  if (!at) return null;
  const cell = (r: string[], k: keyof Draft) => (at[k] == null ? "" : r[at[k]] ?? "").trim();
  const mine = rows.slice(top + 1).filter(r => (cell(r, "name") || cell(r, "amount")) && !/^(grand |sub ?)?totals?:?$/i.test(cell(r, "name")));
  const told = order(mine.flatMap(r => [cell(r, "from"), cell(r, "until")])), first = told ?? dayFirst ?? true;
  const drafts = mine.map((r): Draft => {
    const name = cell(r, "name"), repeats = at.repeats == null ? "once" : readRepeats(cell(r, "repeats")), until = cell(r, "until");
    return {
      name: name.slice(0, 80), amount: cleaned(cell(r, "amount")), repeats, from: readDay(cell(r, "from"), first, shift), until: readDay(until, first, shift), note: cell(r, "note").slice(0, 300),
      category: kindOf(cell(r, "category")) ?? (cell(r, "category") ? "other" : kindOf(name) ?? (repeats && repeats !== "once" ? "subscriptions" : "other")),
    };
  });
  return drafts.length ? { drafts, unsure: told === null, dayFirst: first } : null;
}
