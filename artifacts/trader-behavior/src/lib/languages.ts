/** English, Arabic and Turkish are the site's own languages. Spanish, Chinese, Russian and Korean fall back to English for a new text; French and Portuguese live in one phrases file each (inWords in lib/say.ts). */
export type Lang = "en" | "ar" | "tr" | "es" | "zh" | "ru" | "ko" | "pt" | "fr";
/**
 * The languages people can choose. Russian is hidden since 2026-12-30: its texts stay in the code.
 * To show one again, add it here and name it in WhatYouGet.tsx and PlanCards.tsx. Its addresses (lib/address.ts) come by themselves.
 */
export const LANGS: Lang[] = ["en", "ar", "tr", "es", "pt", "fr", "zh", "ko"];

/** What each country reads, its main language first. A country that is not here reads English. English can be chosen everywhere. */
const SPOKEN: [string, Lang[]][] = [
  ["SA AE KW QA BH OM EG JO IQ YE SY PS SD LY", ["ar"]], ["LB MA DZ TN MR", ["ar", "fr"]],
  ["TR", ["tr"]], ["US", ["en", "es"]], ["BR PT AO MZ CV GW ST TL", ["pt"]],
  ["ES MX AR CO CL PE VE EC GT CU BO DO HN PY SV NI CR PA UY PR", ["es"]], ["AD GQ", ["es", "fr"]],
  ["FR LU MC SN CI ML BF NE TG BJ GA CG CD CM CF GN MG HT BI GP MQ GF RE YT PM NC PF WF BL MF", ["fr"]], ["DJ KM TD", ["fr", "ar"]],
  ["CN TW HK", ["zh"]], ["MO", ["zh", "pt"]], ["KR KP", ["ko"]],
  ["BE CH CA RW MU SC VU", ["en", "fr"]], ["SG MY", ["en", "zh"]], ["CY", ["en", "tr"]], ["GI BZ", ["en", "es"]], ["IL SO ER SS", ["en", "ar"]],
];
const OTHERS = "AF AG AI AL AM AS AT AU AW AX AZ BA BB BD BG BM BN BQ BS BT BW BY CC CK CW CX CZ DE DK DM EE EH ET FI FJ FK FM FO GB GD GE GG GH GL GM GR GU GY HR HU ID IE IM IN IR IS IT JE JM JP KE KG KH KI KN KY KZ LA LC LI LK LR LS LT LV MD ME MH MK MM MN MP MS MT MV MW NA NF NG NL NO NP NR NU NZ PG PH PK PL PN PW RO RS RU SB SE SH SI SJ SK SL SM SR SX SZ TC TH TJ TK TM TO TT TV TZ UA UG UZ VA VC VG VI VN WS ZA ZM ZW";
export const COUNTRIES = [...new Set([...SPOKEN.flatMap(([codes]) => codes.split(" ")), ...OTHERS.split(" ")])];

/** The languages of a country, English always among them. */
export const languagesOf = (country: string | null): Lang[] =>
  [...new Set<Lang>([...(SPOKEN.find(([codes]) => country && codes.split(" ").includes(country))?.[1] ?? []), "en"])].filter(l => LANGS.includes(l));

/** The country of the device's clock, which every browser tells; no other service is asked. An older browser cannot match the two: then the country in its language ("pt-BR"). */
export function countryOf(zone: string | undefined, browser: readonly string[]): string | null {
  type WithZones = Intl.Locale & { getTimeZones?: () => string[]; timeZones?: string[] };
  const zonesOf = (c: string) => { const l = new Intl.Locale(`und-${c}`) as WithZones; return l.getTimeZones?.() ?? l.timeZones ?? []; };
  return COUNTRIES.find(c => zonesOf(c).includes(zone ?? "")) ?? browser.map(l => /-([A-Z]{2})\b/.exec(l)?.[1]).find(c => c && COUNTRIES.includes(c)) ?? null;
}

/** A first visit: a browser set to another language than English says it best. Many people keep theirs in English, so there the country decides. */
export function firstOf(browser: readonly string[], country: () => string | null): Lang {
  const own = browser.map(l => l.slice(0, 2) as Lang).find(l => LANGS.includes(l));
  return own && own !== "en" ? own : languagesOf(country())[0];
}

let here: string | null | undefined;
/** The country someone chose, or else that of their clock. It stays in this browser. */
export const countryNow = (): string | null =>
  localStorage.getItem("tb_country") ?? (here === undefined ? (here = countryOf(Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.languages)) : here);

/** The language that an address names in front: "ar" of /ar/library. Null for every other address. */
export const langOf = (path: string): Lang | null => LANGS.find(l => l === path.split("/")[1]?.toLowerCase()) ?? null;

/** What the address names. Otherwise the saved choice, or the language an account already read in here; on a first visit, that of the browser or the country (firstOf). */
export function firstLang(): Lang {
  const kept = localStorage.getItem("tb_lang") ?? localStorage.getItem("tb_lang_saved")?.split(":")[1];
  return langOf(window.location.pathname.slice(import.meta.env.BASE_URL.length - 1)) ?? LANGS.find(l => l === kept) ?? firstOf(navigator.languages, countryNow);
}
