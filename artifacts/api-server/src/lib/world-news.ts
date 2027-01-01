/**
 * Headlines of major news outlets about what can move the market, each with the way to the outlet's own page.
 *
 * They come from the GDELT Project's list of the world's new articles: files of public data, free for commercial
 * use when GDELT is named and linked (gdeltproject.org/about.html, read 24 December 2026). No outlet's own site or
 * feed is read, and nothing of an article is kept but its headline, its address and when it was seen. New files
 * come every quarter of an hour. Reuters, AP, Bloomberg, the FT and the Wall Street Journal are hardly in the
 * list: the site links to their own pages instead (NewsBits.tsx, SEE_ALSO).
 */
import { gunzip } from "node:zlib";
import { promisify } from "node:util";
import { subjectOf } from "./news-subjects.ts";
import type { FeedItem, NewsLang } from "./news.ts";

const unzip = promisify(gunzip);

/** Web address (its end, or its start with a path) to name, language and home country (none for those at home nowhere in particular). The longer address is looked at first. */
const OUTLETS: Record<string, [string, NewsLang, string]> = {
  "reuters.com": ["Reuters", "en", "gb"], "apnews.com": ["AP", "en", "us"], "bloomberg.com": ["Bloomberg", "en", "us"], "ft.com": ["Financial Times", "en", "gb"], "wsj.com": ["The Wall Street Journal", "en", "us"],
  "cnbc.com": ["CNBC", "en", "us"], "bbc.com": ["BBC", "en", "gb"], "bbc.co.uk": ["BBC", "en", "gb"], "theguardian.com": ["The Guardian", "en", "gb"], "nytimes.com": ["The New York Times", "en", "us"], "washingtonpost.com": ["The Washington Post", "en", "us"],
  "economist.com": ["The Economist", "en", "gb"], "marketwatch.com": ["MarketWatch", "en", "us"], "barrons.com": ["Barron's", "en", "us"], "finance.yahoo.com": ["Yahoo Finance", "en", "us"], "fortune.com": ["Fortune", "en", "us"], "businessinsider.com": ["Business Insider", "en", "us"],
  "cnn.com": ["CNN", "en", "us"], "cbsnews.com": ["CBS News", "en", "us"], "nbcnews.com": ["NBC News", "en", "us"], "abcnews.go.com": ["ABC News", "en", "us"], "npr.org": ["NPR", "en", "us"], "aljazeera.com": ["Al Jazeera", "en", "qa"], "asia.nikkei.com": ["Nikkei Asia", "en", "jp"],
  "channelnewsasia.com": ["CNA", "en", "sg"], "scmp.com": ["South China Morning Post", "en", "hk"], "independent.co.uk": ["The Independent", "en", "gb"], "euronews.com": ["Euronews", "en", "eu"], "dw.com/en": ["DW", "en", "de"], "france24.com/en": ["France 24", "en", "fr"],
  "coindesk.com": ["CoinDesk", "en", "us"], "theblock.co": ["The Block", "en", "us"], "cointelegraph.com": ["Cointelegraph", "en", ""], "decrypt.co": ["Decrypt", "en", "us"], "kitco.com": ["Kitco", "en", "ca"], "oilprice.com": ["OilPrice", "en", "gb"], "arabnews.com": ["Arab News", "en", "sa"], "thenationalnews.com": ["The National", "en", "ae"],
  "aljazeera.net": ["الجزيرة", "ar", "qa"], "alarabiya.net": ["العربية", "ar", "sa"], "aawsat.com": ["الشرق الأوسط", "ar", "sa"], "asharqbusiness.com": ["الشرق", "ar", "sa"], "skynewsarabia.com": ["سكاي نيوز عربية", "ar", "ae"], "cnbcarabia.com": ["CNBC عربية", "ar", "ae"],
  "argaam.com/ar": ["أرقام", "ar", "sa"], "aleqt.com": ["الاقتصادية", "ar", "sa"], "arabic.euronews.com": ["يورونيوز", "ar", "eu"], "bbc.com/arabic": ["BBC عربي", "ar", "gb"], "dw.com/ar": ["DW عربية", "ar", "de"], "france24.com/ar": ["فرانس 24", "ar", "fr"], "arabic.cnn.com": ["CNN بالعربية", "ar", "us"], "independentarabia.com": ["اندبندنت عربية", "ar", "gb"], "alkhaleej.ae": ["الخليج", "ar", "ae"], "albayan.ae": ["البيان", "ar", "ae"],
  "aa.com.tr/tr": ["Anadolu Ajansı", "tr", "tr"], "bloomberght.com": ["Bloomberg HT", "tr", "tr"], "dunya.com": ["Dünya", "tr", "tr"], "ekonomim.com": ["Ekonomim", "tr", "tr"], "ntv.com.tr": ["NTV", "tr", "tr"], "trthaber.com": ["TRT Haber", "tr", "tr"],
  "hurriyet.com.tr": ["Hürriyet", "tr", "tr"], "haberturk.com": ["Habertürk", "tr", "tr"], "milliyet.com.tr": ["Milliyet", "tr", "tr"], "sozcu.com.tr": ["Sözcü", "tr", "tr"], "cumhuriyet.com.tr": ["Cumhuriyet", "tr", "tr"], "tr.euronews.com": ["Euronews", "tr", "eu"], "bbc.com/turkce": ["BBC Türkçe", "tr", "gb"], "dw.com/tr": ["DW Türkçe", "tr", "de"],
  "elpais.com": ["El País", "es", "es"], "expansion.com": ["Expansión", "es", "es"], "eleconomista.es": ["elEconomista", "es", "es"], "elmundo.es": ["El Mundo", "es", "es"], "es.euronews.com": ["Euronews", "es", "eu"], "bbc.com/mundo": ["BBC Mundo", "es", "gb"], "dw.com/es": ["DW", "es", "de"], "france24.com/es": ["France 24", "es", "fr"], "es.cointelegraph.com": ["Cointelegraph", "es", ""], "lanacion.com.ar": ["La Nación", "es", "ar"], "eleconomista.com.mx": ["El Economista", "es", "mx"], "elfinanciero.com.mx": ["El Financiero", "es", "mx"],
  "rbc.ru": ["РБК", "ru", "ru"], "kommersant.ru": ["Коммерсантъ", "ru", "ru"], "vedomosti.ru": ["Ведомости", "ru", "ru"], "forbes.ru": ["Forbes", "ru", "ru"], "interfax.ru": ["Интерфакс", "ru", "ru"], "ru.euronews.com": ["Euronews", "ru", "eu"], "bbc.com/russian": ["BBC", "ru", "gb"], "dw.com/ru": ["DW", "ru", "de"], "forklog.com": ["ForkLog", "ru", ""],
  "yna.co.kr": ["연합뉴스", "ko", "kr"], "hankyung.com": ["한국경제", "ko", "kr"], "mk.co.kr": ["매일경제", "ko", "kr"], "chosun.com": ["조선일보", "ko", "kr"], "joongang.co.kr": ["중앙일보", "ko", "kr"], "donga.com": ["동아일보", "ko", "kr"], "sedaily.com": ["서울경제", "ko", "kr"], "edaily.co.kr": ["이데일리", "ko", "kr"], "blockmedia.co.kr": ["블록미디어", "ko", "kr"], "bbc.com/korean": ["BBC", "ko", "gb"],
  "caixin.com": ["财新", "zh", "cn"], "zaobao.com": ["联合早报", "zh", "sg"], "zaobao.com.sg": ["联合早报", "zh", "sg"], "yicai.com": ["第一财经", "zh", "cn"], "bbc.com/zhongwen": ["BBC", "zh", "gb"], "dw.com/zh": ["DW", "zh", "de"], "cn.nytimes.com": ["纽约时报", "zh", "us"], "udn.com": ["聯合新聞網", "zh", "tw"], "cna.com.tw": ["中央社", "zh", "tw"], "stcn.com": ["证券时报", "zh", "cn"], "cls.cn": ["财联社", "zh", "cn"],
  "lesechos.fr": ["Les Echos", "fr", "fr"], "lemonde.fr": ["Le Monde", "fr", "fr"], "lefigaro.fr": ["Le Figaro", "fr", "fr"], "latribune.fr": ["La Tribune", "fr", "fr"], "bfmtv.com": ["BFM", "fr", "fr"], "rfi.fr/fr": ["RFI", "fr", "fr"], "france24.com/fr": ["France 24", "fr", "fr"], "fr.euronews.com": ["Euronews", "fr", "eu"], "bbc.com/afrique": ["BBC Afrique", "fr", "gb"], "letemps.ch": ["Le Temps", "fr", "ch"], "lecho.be": ["L’Echo", "fr", "be"], "lapresse.ca": ["La Presse", "fr", "ca"],
  "valor.globo.com": ["Valor Econômico", "pt", "br"], "g1.globo.com": ["g1", "pt", "br"], "infomoney.com.br": ["InfoMoney", "pt", "br"], "exame.com": ["Exame", "pt", "br"], "folha.uol.com.br": ["Folha de S.Paulo", "pt", "br"], "estadao.com.br": ["Estadão", "pt", "br"], "cnnbrasil.com.br": ["CNN Brasil", "pt", "br"], "bbc.com/portuguese": ["BBC News Brasil", "pt", "gb"], "dw.com/pt-br": ["DW", "pt", "de"], "pt.euronews.com": ["Euronews", "pt", "eu"], "publico.pt": ["Público", "pt", "pt"], "jornaldenegocios.pt": ["Jornal de Negócios", "pt", "pt"],
};
const ENDS = Object.keys(OUTLETS).sort((a, b) => b.length - a.length);
const SITES = new Set(ENDS.map(e => e.split("/")[0]!));
/** A quick look at a line's address: thousands of lines a file are of sites not listed. */
const mayBe = (line: string) => {
  const labels = line.match(/"url"\s*:\s*"https?:\\?\/\\?\/([^"/\\:]+)/)?.[1]?.toLowerCase().split(".") ?? [];
  return labels.some((_, i) => SITES.has(labels.slice(i).join(".")));
};

/** Whose article an address is. Sites with a language in their address count only where it is listed. */
export function outletOf(url: string): { name: string; lang: NewsLang; country: string } | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^(www|m|amp|edition)\./, "");
  // Pages anybody can write, or pay for, on the outlet's address.
  if (/(^|\.)(blogs?|forum|bbs|community|shop|coupons?|deals|promo|partners?|sponsored|pr|press)\./.test(host) || /\/(sponsored|partner-content|press-releases?|coupons?|paid|brandvoice|advertorial)(\/|$)/i.test(u.pathname)) return null;
  const found = ENDS.find(end => {
    const [site, path] = end.split("/") as [string, string | undefined];
    return (host === site || (host.endsWith("." + site) && !/^(ar|arabic|es|ru|de|fr|it|pt|tr|gr|hu|pl|cn|kr|jp|br|id|fa|per|farsi|ua|hy|ka|bg|mk|sq|sr|ro|el)\./.test(host))) && (!path || u.pathname.startsWith(`/${path}/`));
  });
  return found ? { name: OUTLETS[found]![0], lang: OUTLETS[found]![1], country: OUTLETS[found]![2] } : null;
}

/** The outlet's own name at the end of its headlines is said beside them already. */
export function headlineOf(title: string, outlet: string): string {
  // Chinese sites end with the page's section: " | 產經", "_观点频道_财新网".
  const section = (x: string) => x.replace(/(\s*[|_]\s*[\u4e00-\u9fff]{2,8}(\s?[A-Z]{2,5})?)+$/, "");
  const t = section(title.replace(/\u200b/g, "").replace(/\s+/g, " ").trim()), cut = t.match(/^(.{25,}?)\s+[|–—-]\s+([^|–—-]{2,40})$/);
  return cut && (cut[2]!.toLowerCase().includes(outlet.toLowerCase().split(" ")[0]!) || /news|bbc|cnn|business|noticias|новост|뉴스|网|網|أخبار/i.test(cut[2]!)) ? section(cut[1]!) : t;
}

const LETTERS: Partial<Record<NewsLang, RegExp>> = { ar: /[\u0600-\u06ff]/, ru: /[\u0400-\u04ff]/, ko: /[\uac00-\ud7af]/, zh: /[\u4e00-\u9fff]/ };
const DAY = 86_400_000, MINUTE = 60_000, KEEP = 3 * DAY;
export interface WorldItem extends FeedItem { outlet: string; lang: NewsLang; country: string }

/** Adverts for joining an exchange with somebody's code. */
const ADVERT = /referr?al|(promo|invite|bonus) ?code|\bBONUS ?\d|sponsored|press release|邀[请請]码|邀請碼|推[荐薦]码|推薦碼|추천인|código (de )?(referid|promocional|invitación)|промокод|реферальн|كود (خصم|إحالة|دعوة)/i;
/** Only what an address says about where the reader came from is cut off: some outlets keep the story's number after the "?". */
export function ownAddress(url: string): string {
  const u = new URL(url.replace(/^http:/, "https:"));
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|at_|ns_|xtor|ocid|cmp|ref|src|source|from|fbclid|gclid|mod$|maca|traffic|feed|rss|partner|output|smid|ito)/i.test(k)) u.searchParams.delete(k);
  u.hash = "";
  return u.href;
}

/** One line of the list as a headline worth showing, or null. */
export function worldItem(line: string): WorldItem | null {
  if (!mayBe(line)) return null;
  let r: { url?: string; title?: string; date?: string };
  try { r = JSON.parse(line); } catch { return null; }
  const url = String(r.url ?? ""), who = /^https?:\/\//.test(url) ? outletOf(url) : null, at = Date.parse(String(r.date ?? ""));
  if (!who || !Number.isFinite(at)) return null;
  const title = headlineOf(String(r.title ?? "").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&"), who.name);
  if (title.length < (LETTERS[who.lang] ? 10 : 25) || title.length > 220 || !subjectOf(title) || ADVERT.test(title) || (LETTERS[who.lang] && !LETTERS[who.lang]!.test(title))) return null;
  // A page of prices, not a story.
  if (/\/(prices?|charts?|quotes?|converters?|calculators?)(\/|$)/i.test(new URL(url).pathname)) return null;
  // An old article seen again: many addresses hold their day or month.
  const told = url.match(/\/(20\d\d)[/-](\d{1,2})(?:[/-](\d{1,2}))?(?=[/-])/);
  if (told && Math.abs(Date.UTC(+told[1]!, +told[2]! - 1, +(told[3] ?? new Date(at).getUTCDate())) - at) > KEEP) return null;
  return { title, body: "", url: ownAddress(url), publishedAt: new Date(at).toISOString(), outlet: who.name, lang: who.lang, country: who.country };
}

// ── Reading the files ───────────────────────────────────────────────────────

const items = new Map<string, WorldItem>(), done = new Set<number>();
let working: Promise<void> | null = null, answered = 0;
const BACK = 24 * 60; // minutes looked back when the server starts
const fileOf = (minute: number) => `https://data.gdeltproject.org/gdeltv3/gal/${new Date(minute).toISOString().slice(0, 16).replace(/\D/g, "")}00.gal.json.gz`;

/** The files that should be there and were not read yet, newest first: they come for the first minutes of each quarter of an hour. */
export function wanted(now: number, had: Set<number>): number[] {
  const out: number[] = [];
  for (let m = Math.floor(now / MINUTE) - 2; m > now / MINUTE - BACK; m--) if (m % 15 < 4 && !had.has(m * MINUTE)) out.push(m * MINUTE);
  return out;
}

async function readFile(minute: number): Promise<void> {
  const r = await fetch(fileOf(minute), { headers: { "User-Agent": "Mozilla/5.0 (compatible; NewsReader/1.0)" }, signal: AbortSignal.timeout(20_000) });
  if (r.status === 404) {
    // Not every minute has a file; one may still be on its way.
    if (Date.now() - minute > 12 * MINUTE) done.add(minute);
    return;
  }
  if (!r.ok || Number(r.headers.get("content-length") ?? 0) > 20_000_000) throw new Error(String(r.status));
  const text = (await unzip(Buffer.from(await r.arrayBuffer()), { maxOutputLength: 120_000_000 })).toString("utf8");
  done.add(minute);
  answered = Date.now();
  let n = 0;
  for (let from = 0, to; from < text.length; from = to + 1) {
    to = text.indexOf("\n", from);
    if (to < 0) to = text.length;
    const found = worldItem(text.slice(from, to));
    // The first time an article was seen is the nearest to when it came out.
    if (found && !(items.get(found.url)?.publishedAt! <= found.publishedAt)) items.set(found.url, found);
    if (++n % 500 === 0) await new Promise(next => setImmediate(next)); // other visitors don't wait for this
  }
}

async function catchUp(): Promise<void> {
  const list = wanted(Date.now(), done);
  // One at a time, so a slow line keeps room for everything else.
  for (const m of list) {
    try { await readFile(m); } catch { break; } // it doesn't answer: another time
  }
  const old = Date.now() - KEEP;
  for (const [url, i] of items) if (Date.parse(i.publishedAt) < old) items.delete(url);
  for (const m of done) if (m < old) done.delete(m);
}

/** What is known now. Newer files are read behind it, so nobody waits for them, and only `after` the official news came in. */
export function worldNews(after?: Promise<unknown>): { items: WorldItem[]; answered: number } {
  working ??= Promise.resolve(after).catch(() => {}).then(catchUp).finally(() => { setTimeout(() => { working = null; }, 45_000).unref(); });
  return { items: [...items.values()], answered };
}
