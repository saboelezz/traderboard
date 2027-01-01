/**
 * News for traders, only from sources whose own terms let a paid site reuse their text.
 *
 * `open` sources are public bodies whose notice (checked 22 December 2026, address beside each) allows
 * reuse when they are named. Their stories get a brief and a longer summary of their own sentences.
 * `link` sources are public bodies that don't forbid it but grant no clear licence: only their headline is
 * shown, unchanged, and it opens their own page. So do the headlines of major news outlets (world-news.ts).
 * Every other feed needs its outlet's written permission first, because its terms forbid commercial use or
 * could not be read. Those are off, and NEWS_ALLOWED turns on the ones that have agreed. Even then only
 * the headline, the brief from their feed and the link are shown, and their pages are never read.
 */
import { aboutOf, subjectOf, type About, type Subject } from "./news-subjects.ts";
import { outletOf, worldNews } from "./world-news.ts";

export type NewsTopic = "crypto" | "economy" | "official";
export type NewsLang = "en" | "ar" | "tr" | "es" | "zh" | "ru" | "ko" | "fr" | "pt";
export interface NewsSource { id: string; name: string; url: string; topic: NewsTopic; lang: NewsLang; /** Its terms allow reuse with credit. */ open?: true; /** Only its headline, about what can move the market, with the link. */ link?: true; /** Minutes between two readings; two when not said. */ every?: number; /** Titles or addresses to keep, for bodies that publish far more than market news. */ only?: RegExp }

const open = (id: string, name: string, topic: NewsTopic, url: string, extra: Partial<NewsSource> = {}): NewsSource => ({ id, name, url, topic, lang: "en", open: true, ...extra });
const link = (id: string, name: string, url: string, lang: NewsLang = "en"): NewsSource => ({ id, name, url, topic: "official", lang, link: true });
const s = (id: string, name: string, topic: NewsTopic, url: string, lang: NewsLang = "en"): NewsSource => ({ id, name, url, topic, lang });
const MONEY_CASES = /crypto|bitcoin|digital asset|stablecoin|securities|investors?\b|investment|insider trading|money launder|ponzi|commodit|market manipulation/i;
export const NEWS_SOURCES: NewsSource[] = [
  // US government work, in the public domain; each asks to be named as the source.
  open("fed", "Federal Reserve", "official", "https://www.federalreserve.gov/feeds/press_all.xml"), // federalreserve.gov/disclaimer.htm
  open("fed-speeches", "Federal Reserve", "official", "https://www.federalreserve.gov/feeds/speeches.xml"),
  open("sec", "SEC", "official", "https://www.sec.gov/news/pressreleases.rss"), // sec.gov/about/privacy-information
  open("sec-statements", "SEC", "official", "https://www.sec.gov/news/speeches-statements.rss"),
  open("cftc", "CFTC", "official", "https://www.cftc.gov/RSS/RSSGP/rssgp.xml"), // cftc.gov/WebPolicy
  open("ftc", "FTC", "official", "https://www.ftc.gov/feeds/press-release.xml", { only: MONEY_CASES }), // ftc.gov/policy-notices/website-policy
  open("doj", "US Department of Justice", "official", "https://www.justice.gov/news/rss?type=press_release", { only: MONEY_CASES }), // justice.gov/legalpolicies
  open("bea", "US Bureau of Economic Analysis", "economy", "https://apps.bea.gov/rss/rss.xml", { only: /^(?!.*\b(County|by State)\b)/ }), // bea.gov/help/faq/147
  // The US Bureau of Labor Statistics refuses programs that don't name a person to write to, so its own list is left out.
  open("eia", "US Energy Information Administration", "economy", "https://www.eia.gov/rss/todayinenergy.xml"), // eia.gov/about/copyrights_reuse.php
  open("treasury", "US Treasury", "official", "https://public.govdelivery.com/topics/USTREAS_49/feed.rss"),
  open("whitehouse", "The White House", "official", "https://www.whitehouse.gov/presidential-actions/feed/", { only: /tariff|trade|import|export|econom|crypto|digital|energy|petroleum|\boil\b|financ|federal reserve|sanction|critical mineral/i }), // whitehouse.gov/copyright
  open("register", "US Federal Register", "official", "https://www.federalregister.gov/api/v1/documents.rss?conditions%5Bterm%5D=%22digital+asset%22", { every: 10, only: /digital|crypto|stablecoin|token|blockchain|derivativ/i }),
  open("occ", "OCC", "official", "https://www.occ.gov/rss/occ_news.xml"),
  open("fdic", "FDIC", "official", "https://public.govdelivery.com/topics/USFDIC_26/feed.rss", { only: /stablecoin|crypto|digital asset|(final|proposed) rule|bank failure|failed bank|quarterly banking profile|genius act/i }),
  open("ustr", "US Trade Representative", "official", "https://ustr.gov/rss.xml", { only: /tariff|trade (deal|agreement|war|talks)|reciprocal|section (301|232)/i }),
  open("state", "US State Department", "official", "https://www.state.gov/rss-feed/press-releases/feed/", { only: /sanctions|tariff|trade (deal|agreement)|\boil\b|ceasefire/i }),
  open("census", "US Census Bureau", "economy", "https://www.census.gov/economic-indicators/indicator.xml"),
  open("cbo", "US Congressional Budget Office", "economy", "https://www.cbo.gov/publications/all/rss.xml", { every: 10, only: /economy|economic|budget projection|monthly budget review|deficit|federal debt|debt limit|tariff/i }),
  open("gao", "US Government Accountability Office", "economy", "https://www.gao.gov/rss/reports.xml", { every: 10, only: /federal debt|debt limit|crypto|digital asset|blockchain|financial (stability|market|regulat)|federal reserve/i }),
  // UK Open Government Licence v3.0: named, with a link to the licence (the end of News.tsx).
  open("hmt", "HM Treasury", "official", "https://www.gov.uk/government/organisations/hm-treasury.atom"), // nationalarchives.gov.uk/doc/open-government-licence/version/3
  open("govuk-crypto", "GOV.UK", "official", "https://www.gov.uk/search/news-and-communications.atom?keywords=cryptoassets", { every: 10, only: /crypto|digital asset|stablecoin|token|blockchain/i }),
  open("ons", "UK Office for National Statistics", "economy", "https://www.ons.gov.uk/releasecalendar?rss", { only: /inflation|price ind|gdp|labour market|unemployment|retail sales|public sector finances|economic commentary|average weekly earnings/i }), // ons.gov.uk/help/termsandconditions
  // Statistics Canada Open Licence, and Japan's Public Data License 1.0: named, with changes stated.
  open("statcan", "Statistics Canada", "economy", "https://www150.statcan.gc.ca/n1/rss/dai-quo/0-eng.atom", { every: 10, only: /consumer price|gross domestic|labour force survey|retail trade|international merchandise/i }), // statcan.gc.ca/en/terms-conditions/open-licence
  open("fsa-jp", "Financial Services Agency of Japan", "official", "https://www.fsa.go.jp/fsaEnNewsList_rss2.xml", { every: 10, only: /crypto|stablecoin|digital|token|strateg|market/i }), // fsa.go.jp/en/rules
  // Free reuse with the source named and changes stated; buyers must be told it is free there (Plans page and the end of News.tsx).
  // Pieces with a named author, such as speeches, interviews and blog posts, need permission, so they are left out.
  open("ecb", "European Central Bank", "official", "https://www.ecb.europa.eu/rss/press.html", { only: /\/press\/(pr|govcdec|accounts)\// }), // ecb.europa.eu: disclaimer
  open("ecb-banks", "ECB Banking Supervision", "official", "https://www.bankingsupervision.europa.eu/rss/press.html", { every: 10, only: /\/press\/pr\// }), // bankingsupervision.europa.eu: disclaimer
  open("eba", "European Banking Authority", "official", "https://www.eba.europa.eu/rss.xml", { every: 10, only: /crypto|stablecoin|token|\bmica\b|digital|stress test|risk assessment/i }), // eba.europa.eu/legal-notice
  // Creative Commons BY 4.0: named, with changes stated.
  open("eurostat", "Eurostat", "economy", "https://ec.europa.eu/eurostat/en/search?p_p_id=estatsearchportlet_WAR_estatsearchportlet&p_p_lifecycle=2&p_p_state=maximized&p_p_mode=view&p_p_resource_id=atom&_estatsearchportlet_WAR_estatsearchportlet_collection=CAT_EURNEW", { every: 10, only: /inflation|\bgdp\b|unemployment|euro area|industrial production|retail trade|house prices|government (debt|deficit)|trade (surplus|deficit|balance)|energy prices|fuel prices/i }), // ec.europa.eu/eurostat/help/copyright-notice
  open("ec", "European Commission", "official", "https://ec.europa.eu/commission/presscorner/api/rss?language=en"), // commission.europa.eu/legal-notice_en
  open("ec-es", "European Commission", "official", "https://ec.europa.eu/commission/presscorner/api/rss?language=es", { lang: "es" }),
  open("ec-fr", "European Commission", "official", "https://ec.europa.eu/commission/presscorner/api/rss?language=fr", { lang: "fr" }),
  open("ec-pt", "European Commission", "official", "https://ec.europa.eu/commission/presscorner/api/rss?language=pt", { lang: "pt" }),

  // Only the headline, unchanged, with the link.
  link("boj", "Bank of Japan", "https://www.boj.or.jp/en/rss/whatsnew.xml"),
  link("rbnz", "Reserve Bank of New Zealand", "https://www.rbnz.govt.nz/feeds/news"),
  link("riksbank", "Sveriges Riksbank", "https://www.riksbank.se/en-gb/rss/press-releases/"),
  link("norges", "Norges Bank", "https://www.norges-bank.no/en/rss-feeds/Press-releases---Norges-Bank/"),
  link("hkma", "Hong Kong Monetary Authority", "https://www.hkma.gov.hk/eng/other-information/rss/rss_press-release.xml"),
  link("hkma-zh", "香港金融管理局", "https://www.hkma.gov.hk/chi/other-information/rss/rss_press-release.xml", "zh"),
  link("hk-news-zh", "香港政府新聞網", "https://www.news.gov.hk/tc/categories/finance/html/articlelist.rss.xml", "zh"),
  link("bok", "한국은행", "https://www.bok.or.kr/portal/bbs/P0000559/news.rss?menuNo=200690", "ko"),

  // Off until the outlet agrees in writing (NEWS_ALLOWED).
  s("coindesk", "CoinDesk", "crypto", "https://www.coindesk.com/arc/outboundfeeds/rss/"),
  s("theblock", "The Block", "crypto", "https://www.theblock.co/rss.xml"),
  s("cointelegraph", "Cointelegraph", "crypto", "https://cointelegraph.com/rss"),
  s("decrypt", "Decrypt", "crypto", "https://decrypt.co/feed"),
  s("dlnews", "DL News", "crypto", "https://www.dlnews.com/arc/outboundfeeds/rss/"),
  s("defiant", "The Defiant", "crypto", "https://thedefiant.io/api/feed"),
  s("cryptoslate", "CryptoSlate", "crypto", "https://cryptoslate.com/feed/"),
  s("bitcoinmagazine", "Bitcoin Magazine", "crypto", "https://bitcoinmagazine.com/feed"),
  s("chainalysis", "Chainalysis", "crypto", "https://blog.chainalysis.com/feed/"),
  s("guardian", "The Guardian", "crypto", "https://www.theguardian.com/technology/cryptocurrencies/rss"),
  s("cnbc", "CNBC", "economy", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664"),
  s("bbc", "BBC", "economy", "https://feeds.bbci.co.uk/news/business/rss.xml"),
  s("marketwatch", "MarketWatch", "economy", "https://feeds.content.dowjones.io/public/rss/mw_topstories"),
  s("nyt", "The New York Times", "economy", "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml"),
  s("boe", "Bank of England", "official", "https://www.bankofengland.co.uk/rss/news"),
  s("esma", "ESMA", "official", "https://www.esma.europa.eu/rss.xml"),
  s("fca", "FCA", "official", "https://www.fca.org.uk/news/rss.xml"),
  s("bis", "BIS", "official", "https://www.bis.org/doclist/all_pressrels.rss"),
  s("cointelegraph-ar", "Cointelegraph", "crypto", "https://ar.cointelegraph.com/rss", "ar"),
  s("cointelegraph-tr", "Cointelegraph", "crypto", "https://tr.cointelegraph.com/rss", "tr"),
  s("cointelegraph-es", "Cointelegraph", "crypto", "https://es.cointelegraph.com/rss", "es"),
  s("criptonoticias", "CriptoNoticias", "crypto", "https://www.criptonoticias.com/feed/", "es"),
  s("cointelegraph-zh", "Cointelegraph", "crypto", "https://cn.cointelegraph.com/rss", "zh"),
  s("cointelegraph-ru", "Cointelegraph", "crypto", "https://ru.cointelegraph.com/rss", "ru"),
  s("forklog", "ForkLog", "crypto", "https://forklog.com/feed", "ru"),
  s("cointelegraph-ko", "Cointelegraph", "crypto", "https://kr.cointelegraph.com/rss", "ko"),
  s("blockmedia", "Block Media", "crypto", "https://www.blockmedia.co.kr/feed", "ko"),
  s("cointelegraph-fr", "Cointelegraph", "crypto", "https://fr.cointelegraph.com/rss", "fr"),
  s("cointelegraph-pt", "Cointelegraph", "crypto", "https://br.cointelegraph.com/rss", "pt"),
];

export interface FeedItem { title: string; body: string; url: string; publishedAt: string; }
export interface Article extends FeedItem {
  id: string; source: string; topic: NewsTopic; lang: NewsLang;
  /** About digital assets, whoever published it. */
  crypto: boolean;
  /** A public source whose text may be reused with credit. */
  open: boolean;
  /** Only a headline: it opens the outlet's own page. */
  link: boolean;
  /** What it is about, when that can move the whole market. */
  subject: Subject | null;
  /** The same in more detail, for the site's own words where the source's text can't be shown. */
  about: About | null;
  /** The country it comes from, "eu" for the European Union, "" when it is at home nowhere in particular. */
  country: string;
  /** Coins it is about, whoever holds them. With `whole` it names none, but can move all of them: then it is Bitcoin. */
  logos: string[]; whole: boolean;
  /** Coins the customer trades that the headline or extract names. */
  coins: string[];
  /** Other outlets that carried the same story. */
  also: string[];
}

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", reg: "®", trade: "™", copy: "©", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
const point = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");
const decode = (t: string) => t.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (all, k: string) =>
  k[0] !== "#" ? ENTITY[k.toLowerCase()] ?? all : /^#x/i.test(k) ? point(parseInt(k.slice(2), 16)) : point(Number(k.slice(1))));
const strip = (t: string) => t.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ");
/** Feed text as plain words: feeds hold markup both as it is and escaped. */
const plain = (t: string) => decode(strip(decode(strip(t.replace(/<!\[CDATA\[|\]\]>/g, ""))))).replace(/\s+/g, " ").trim();

const tag = (item: string, name: string) => item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? "";
const shorten = (t: string, max: number) => (t.length <= max ? t : t.slice(0, max).replace(/\s+\S*$/, "") + "…");

/** Where each sentence ends. "U.S.", "Dec." and "4 p.m. ET" don't end one. */
function sentenceEnds(t: string): number[] {
  return [...t.matchAll(/[。！？]|[.!?؟]["”’»)]*(?=\s|$)/g)]
    .filter(m => !/(^|[\s.])[A-Z][a-z]{0,3}$|\b[ap]\.m$/.test(t.slice(0, m.index)))
    .map(m => m.index + m[0].length);
}

/** Ends a summary at the end of a sentence where it can, so it reads as finished. */
function wholeSentences(t: string, max: number): string {
  if (t.length <= max && !/(…|\.\.\.|\[…\]|\[\.\.\.\])$/.test(t)) return t;
  const part = t.slice(0, max);
  // The cut itself may fall just after a full stop inside a number or name.
  const end = sentenceEnds(part).filter(e => e < part.length).at(-1) ?? 0;
  return end >= 60 ? part.slice(0, end) : shorten(t, max);
}

function dateOf(item: string): number {
  const raw = plain(tag(item, "pubDate") || tag(item, "published") || tag(item, "dc:date") || tag(item, "updated")) || decode(item).match(/datetime="([^"]+)"/)?.[1] || "";
  // "Friday, December 18, 2026 - 11:27"
  return Date.parse(raw.replace(/^[A-Z][a-z]+day, (?=[A-Z][a-z]+ \d)/, "").replace(/ - (?=\d\d:\d\d$)/, " ").replace(/ JST$/, " +0900"));
}

/** Only an ordinary secure address is ever linked; the outlet's tracking marks are dropped. */
function linkOf(item: string): string | null {
  const raw = plain(tag(item, "link")) || decode(item.match(/<link\b[^>]*\bhref="([^"]+)"/i)?.[1] ?? "");
  try {
    const u = new URL(raw);
    if (u.protocol === "http:") u.protocol = "https:";
    if (u.protocol !== "https:") return null;
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|mod$|at_|ref$)/.test(k)) u.searchParams.delete(k);
    return u.href;
  } catch { return null; }
}

/** A brief worth reading: not the headline again, not a lone word, and never cut mid-word. */
export function briefOf(text: string, title: string): string {
  const body = plain(text)
    .replace(/\s*((The|This) post .{0,300}|Read (more|the full story)\b.*|Continue reading.*|Сообщение .{0,300} появились? сначала на .*|La (entrada|nota) .{0,300} se publicó primero en .*)$/i, "")
    // Korean stories open with the reporter's name.
    .replace(/^\[[^\]]{2,30}기자\]\s*/, "")
    // US press releases open with who to call, and the city.
    .replace(/^.{0,500}?\bWASHINGTON(, D\.?C\.?)?\s*[—–-]+\s*/, "")
    .replace(/^By the President of the United States of America,? A Proclamation\s*(1\.\s*)?/i, "")
    .replace(/^By the authority vested in me .{0,900}?hereby ordered( as follows)?:?\s*(Sec(tion|\.) 1\.\s*([A-Z][\w ]{2,40}\.\s*)?)?/i, "")
    .replace(/^European Commission [\w ]{4,40}? Brussels, \d{1,2} [A-Z][a-z]+ 20\d\d\s*/, "")
    // ESMA opens with a date and its page's labels.
    .replace(/^\d{1,2} [A-Z][a-z]+ 20\d\d .*?(?=The European Securities and Markets Authority)/, "");
  let rest = body;
  for (let at = 0; title.length >= 15 && (at = rest.indexOf(title)) >= 0 && at < 40;) rest = rest.slice(at + title.length).replace(/^[\s.:–—-]+/, "");
  return rest.length < (/[\u3040-\u9fff\uac00-\ud7af]/.test(rest) ? 15 : 40) ? "" : wholeSentences(rest, 320);
}

/** Some sites, the Fed among them, cut their descriptions at a number of letters, even inside a word. Where a speech was held is no such text. */
const unfinished = (t: string) => t.length >= 140 && !/^(Speech|Testimony|Remarks)\b/.test(t) && !/[.!?…。！？؟]["”’»)\]]*$/.test(t);
/** The same text read on from the page itself, to the end of a sentence. */
export function readOn(cut: string, html: string): string {
  const t = plain(html.slice(Math.max(0, html.search(/<body\b/i)))).replace(/ (?=[.,;:])/g, ""), at = t.indexOf(cut.slice(0, 60));
  return at < 0 ? "" : wholeSentences(t.slice(at, at + 900).replace(/ For media inquiries.*$/i, ""), 320);
}

/** What a site says about itself on every page, or to every visitor. */
const ABOUT = /official website|central bank of (the United States|the European Union)|owned by \d+ central banks|cookie|javascript|https:\/\/ means|\.gov website|subscribe/i;
/** The brief a story's own page gives: its description, or else its first real paragraph. */
export function briefFromPage(html: string, title: string): string {
  const metas = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const name of ["og:description", "description", "twitter:description"]) {
    const m = metas.find(x => new RegExp(`(name|property)=["']${name}["']`, "i").test(x));
    const brief = briefOf(m?.match(/content="([^"]*)"/i)?.[1] ?? m?.match(/content='([^']*)'/i)?.[1] ?? "", title);
    // Some sites give the same line about themselves on every page.
    if (brief.length >= 60 && !ABOUT.test(brief)) return (unfinished(brief) && readOn(brief, html)) || brief;
  }
  const main = html.slice(Math.max(0, html.search(/<(main|article)\b|id="(article|main|content)"/i)));
  for (const m of main.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const text = plain(m[1]!);
    if (text.length >= 80 && !ABOUT.test(text)) return briefOf(text, title);
  }
  return "";
}

const sentencesOf = (t: string) => { let from = 0; return sentenceEnds(t).map(end => { const x = t.slice(from, end).trim(); from = end; return x; }); };
/** One or two whole sentences: enough to know what it says. What follows the last one is often a piece of a table. */
export const twoSentences = (t: string): string => {
  const two = sentencesOf(t).slice(0, 2).join(" ");
  return two.length >= 60 ? two : unfinished(t) ? t.replace(/\s+\S*$/, "") + "…" : t;
};

/** The White House writes its titles in capitals only. */
const SHORT = /^(US|U\.S\.|USA|EU|UK|UAE|AI|IRS|SEC|CFTC|GENIUS|CLARITY|NATO|OPEC)$/;
export function calmTitle(title: string): string {
  if (/[a-z]/.test(title) || title.length < 20 || !/[A-Z]/.test(title)) return title;
  return title.split(" ").map((w, i) => SHORT.test(w.replace(/[^A-Z.]/g, "")) ? w : i && /^(a|an|and|at|by|for|from|in|into|of|on|or|the|to|with)$/i.test(w) ? w.toLowerCase() : w.toLowerCase().replace(/(^|[-“"(])[a-z]/g, c => c.toUpperCase())).join(" ");
}

export function parseFeed(xml: string): FeedItem[] {
  return xml.split(/<(?:item|entry)(?=[\s>])/i).slice(1).flatMap(part => {
    const item = part.split(/<\/(?:item|entry)>/i)[0]!;
    const title = plain(tag(item, "title")), url = linkOf(item), at = dateOf(item);
    if (!title || !url || !Number.isFinite(at)) return [];
    const body = plain(tag(item, "description") || tag(item, "summary"));
    return [{ title: shorten(title, 220), body: briefOf(body, title), url, publishedAt: new Date(at).toISOString() }];
  });
}

/** General outlets and regulators cover far more than markets: only what can matter to a trader is kept. */
const MARKETS = /crypto|bitcoin|\bether(eum)?\b|stablecoin|blockchain|digital (asset|euro|pound|currenc)|token|interest rate|rate (cut|hike|decision)|\brates\b|monetary|inflation|\bcpi\b|\bfomc\b|\bfed\b|federal reserve|central bank|\becb\b|econom|recession|\bgdp\b|jobs report|unemployment|payroll|stocks?\b|\bs&p\b|nasdaq|\bdow\b|bonds?\b|treasur|yields?\b|dollar|\byen\b|\beuro\b|\bgold\b|\boil\b|tariff|futures|derivativ|investors?\b|markets?\b|trading|hedge fund|\betfs?\b|securities|financ|banks?\b|econom[ií]a|inflaci|mercado|energ/i;
/** Office business that no trader needs. */
const ROUTINE = /^(corporate report|guidance|statutory guidance|transparency data|correspondence|form|notice):|former employee|approval of (the )?application|termination of enforcement|seeks candidates|committee dates|appointments? (to|for)|participants$|index-linked|exchange of letters|consolidated tape/i;
const CRYPTO = /crypto|bitcoin|\bether(eum)?\b|stablecoin|blockchain|digital asset|token|on-?chain|criptoactiv|criptomoned/i;
const fits = (src: NewsSource, a: FeedItem) => src.link ? !!subjectOf(a.title) : src.only ? src.only.test(`${a.title} ${a.url}`) : src.topic === "crypto" || (src.open && src.topic === "economy") || (MARKETS.test(a.title) && !(src.topic === "official" && ROUTINE.test(a.title)));

/** Names a story may use instead of the ticker. */
const NAMES: Record<string, RegExp> = {
  BTC: /bitcoin|بيتكوين|البيتكوين|биткоин|биткойн|비트코인|比特币/i, ETH: /ethereum|\bether\b|إيثر|эфир|이더리움|以太/i, SOL: /solana|سولانا|солан|솔라나/i,
  XRP: /\bripple\b|ريبل|리플|瑞波/i, DOGE: /dogecoin|دوجكوين|도지코인|狗狗币/i, BNB: /binance coin|bnb chain/i, ADA: /cardano/i, AVAX: /avalanche/i, DOT: /polkadot/i,
  LINK: /chainlink/i, LTC: /litecoin/i, TRX: /\btron\b/i, TON: /toncoin/i, SHIB: /shiba inu/i, UNI: /uniswap/i, NEAR: /near protocol/i, SUI: /sui network/i, ARB: /arbitrum/i, HYPE: /hyperliquid/i,
};
export function coinsIn(text: string, coins: string[]): string[] {
  return coins.filter(c => {
    if (!/^[A-Z0-9]{2,15}$/.test(c)) return false;
    // A ticker is written in capitals; "link" or "near" in a sentence is only a word.
    return NAMES[c]?.test(text) || new RegExp(`(^|[^A-Za-z0-9])${c}([^A-Za-z0-9]|$)`).test(text);
  });
}

/** Which logos stand beside a story. */
function logosOf(text: string, subject: Subject | null, about: About | null, crypto: boolean, own: string[]): { logos: string[]; whole: boolean } {
  const named = [...new Set([...coinsIn(text, Object.keys(NAMES)), ...own])].slice(0, 3);
  if (named.length) return { logos: named, whole: false };
  if (about === "stable" || /stablecoin/i.test(text)) return { logos: ["USDT", "USDC"], whole: false };
  return subject || crypto ? { logos: ["BTC"], whole: true } : { logos: [], whole: false };
}

/** Where a source is at home, from its address. */
const HOMES: [RegExp, string][] = [
  [/\.europa\.eu$/, "eu"], [/\.gov\.uk$|^www\.gov\.uk$|bankofengland\.co\.uk$|fca\.org\.uk$/, "gb"], [/\.gc\.ca$/, "ca"], [/\.go\.jp$|boj\.or\.jp$/, "jp"], [/\.govt\.nz$/, "nz"], [/riksbank\.se$/, "se"], [/norges-bank\.no$/, "no"],
  [/\.gov\.hk$/, "hk"], [/bok\.or\.kr$/, "kr"], [/\.gov$|govdelivery\.com$/, "us"],
];
export const countryOf = (url: string): string => { const host = new URL(url).hostname; return HOMES.find(([at]) => at.test(host))?.[1] ?? outletOf(url)?.country ?? ""; };

const words = (t: string) => new Set(t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
function sameStory(a: Set<string>, b: Set<string>): boolean {
  if (a.size < 4 || b.size < 4) return false;
  let both = 0;
  for (const w of a) if (b.has(w)) both++;
  return both / (a.size + b.size - both) >= 0.6;
}

const DAY = 86_400_000;
/** One list, newest first: fresh stories only, a fair share for each outlet, and each story once. */
const ofItsOwn = (a: Article) => a.open || (a.link && a.topic === "official");
export function mergeNews(feeds: { source: NewsSource; items: FeedItem[] }[], coins: string[], now = Date.now()): Article[] {
  const all = feeds.flatMap(({ source, items }) => {
    const oldest = now - (source.link || !(source.topic === "official" || source.open) ? 10 : 30) * DAY;
    const country = countryOf(source.url);
    return items
      .filter(i => { const at = Date.parse(i.publishedAt); return at >= oldest && at <= now + 3_600_000 && fits(source, i); })
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, source.lang !== "en" && !source.open ? 30 : 12)
      .map((i): Article => {
        const title = source.open ? calmTitle(i.title) : i.title, body = source.link ? "" : twoSentences(i.body), text = `${title} ${body}`;
        const subject = subjectOf(title), about = aboutOf(title, subject), crypto = source.topic === "crypto" || CRYPTO.test(text), own = coinsIn(text, coins);
        return { title, body, url: i.url, publishedAt: i.publishedAt, id: i.url, source: source.name, topic: source.topic, lang: source.lang, crypto, open: !!source.open, link: !!source.link, subject, about, country, ...logosOf(text, subject, about, crypto, own), coins: own, also: [] };
      });
  }).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const kept: { a: Article; w: Set<string> }[] = [];
  for (const a of all) {
    const w = words(a.title);
    // Two public bodies never tell the same story, however alike their titles: each has its own minutes and decisions.
    const twin = kept.find(k => k.a.lang === a.lang && (k.a.url === a.url || (!(ofItsOwn(k.a) && ofItsOwn(a) && k.a.source !== a.source) && (k.a.title === a.title || sameStory(k.w, w)))));
    if (!twin) kept.push({ a, w });
    else if (twin.a.source !== a.source && !twin.a.also.includes(a.source)) twin.a.also.push(a.source);
  }
  return kept.map(k => k.a);
}

// ── Reading the feeds ───────────────────────────────────────────────────────

const MINUTE = 60_000, RETRY = 2 * MINUTE, STALE = 10 * MINUTE, MAX_BYTES = 3_000_000;
/** The first visitor waits no longer than this for slow sources; their stories come with the next look, a minute later. */
const PATIENCE = 4_000;
/** Pages read for a brief at each refresh, for open sources whose feeds give only headlines. */
const BRIEFS = 6;
interface Kept { items: FeedItem[]; next: number; loading?: Promise<void>; /** When it last answered. */ answered?: number; /** What it said its copy was, so it only answers in full when something changed. */ tag?: string; since?: string }
const kept = new Map<string, Kept>();
/** Pages that gave no brief, and when they were asked: not again within the hour. */
const noBrief = new Map<string, number>();

const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; NewsReader/1.0)" };
const site = (url: string) => { const h = new URL(url).hostname.split("."); return h.slice(/^(co|com|org|gov)$/.test(h.at(-2) ?? "") ? -3 : -2).join("."); };
/** Only pages of open sources are read, and only on their own site. */
const ownPage = (src: NewsSource, url: string) => !!src.open && url.startsWith("https://") && site(src.url) === site(url);

/** A story's page, read only on the outlet's own site, wherever it sends us. */
async function readPage(src: NewsSource, url: string): Promise<string> {
  for (let hop = 0; hop < 3 && ownPage(src, url); hop++) {
    const r = await fetch(url, { headers: HEADERS, redirect: "manual", signal: AbortSignal.timeout(8_000) });
    const to = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
    if (to) { url = new URL(to, url).href; continue; }
    if (r.status === 429 || r.status >= 500) throw new Error(String(r.status));
    return r.ok && /html/.test(r.headers.get("content-type") ?? "") ? (await r.text()).slice(0, MAX_BYTES) : "";
  }
  return "";
}

async function addBriefs(src: NewsSource, items: FeedItem[], before: FeedItem[]) {
  const known = new Map(before.filter(i => i.body).map(i => [i.url, i.body]));
  const wanting = (i: FeedItem) => !i.body || unfinished(i.body);
  for (const i of items) if (wanting(i)) i.body = known.get(i.url) ?? i.body;
  // Only the outlet's own pages are read, whatever address its feed names.
  const hour = Date.now() - 60 * MINUTE;
  for (const [url, at] of noBrief) if (at < hour) noBrief.delete(url);
  const missing = items.filter(i => wanting(i) && !noBrief.has(i.url) && fits(src, i) && ownPage(src, i.url)).slice(0, BRIEFS);
  await Promise.all(missing.map(async i => {
    try {
      const page = await readPage(src, i.url);
      i.body = i.body ? readOn(i.body, page) || i.body : briefFromPage(page, i.title);
    } catch { /* the headline and link still show */ }
    if (wanting(i)) noBrief.set(i.url, Date.now());
  }));
}

async function load(src: NewsSource, k: Kept) {
  try {
    const r = await fetch(src.url, { headers: { ...HEADERS, Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*", ...(k.tag && { "If-None-Match": k.tag }), ...(k.since && { "If-Modified-Since": k.since }) }, signal: AbortSignal.timeout(10_000) });
    const next = Date.now() + (src.every ?? 2) * MINUTE;
    if (r.status === 304) { k.next = next; k.answered = Date.now(); return; }
    if (!r.ok || Number(r.headers.get("content-length") ?? 0) > MAX_BYTES) throw new Error(String(r.status));
    const items = parseFeed((await r.text()).slice(0, MAX_BYTES));
    if (items.length === 0) throw new Error("empty");
    await addBriefs(src, items, k.items);
    k.items = items;
    k.next = next;
    k.answered = Date.now();
    k.tag = r.headers.get("etag") ?? undefined;
    k.since = r.headers.get("last-modified") ?? undefined;
  } catch { k.next = Date.now() + RETRY; }
}

/** All customers share one copy, so each source is asked at most once in two minutes. */
export async function readNews(lang: NewsLang, coins: string[]) {
  // NEWS_OFF: outlets to leave out, by id, separated by commas.
  // NEWS_ALLOWED: outlets that agreed in writing to be shown, the same way.
  const ids = (name: string) => new Set((process.env[name] ?? "").split(",").map(x => x.trim()));
  const off = ids("NEWS_OFF"), allowed = ids("NEWS_ALLOWED");
  const sources = NEWS_SOURCES.filter(x => (x.lang === "en" || x.lang === lang) && (x.open || x.link || allowed.has(x.id)) && !off.has(x.id));
  const all = Promise.all(sources.map(src => {
    let k = kept.get(src.id);
    if (!k) kept.set(src.id, (k = { items: [], next: 0 }));
    const slot = k;
    if (Date.now() >= slot.next) slot.loading ??= load(src, slot).finally(() => { slot.loading = undefined; });
    // With a recent copy at hand, show it now and refresh behind it. After a quiet spell, wait for the new one.
    return slot.items.length && Date.now() < slot.next + STALE ? undefined : slot.loading;
  }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([all, new Promise(enough => { timer = setTimeout(enough, PATIENCE); })]);
  if (!sources.some(x => kept.get(x.id)!.items.length)) await all;
  clearTimeout(timer);
  const feeds = sources.map(source => ({ source, items: kept.get(source.id)!.items }));
  // NEWS_OFF=world leaves out the headlines of news outlets.
  const world = off.has("world") ? null : worldNews(all);
  const outlets = new Map<string, { source: NewsSource; items: FeedItem[] }>();
  for (const i of world?.items ?? []) {
    if (i.lang !== "en" && i.lang !== lang) continue;
    const key = `${i.lang}:${i.outlet}`;
    if (!outlets.has(key)) outlets.set(key, { source: { ...link(key, i.outlet, i.url, i.lang), topic: "economy" }, items: [] });
    outlets.get(key)!.items.push(i);
  }
  const articles = mergeNews([...feeds, ...outlets.values()], coins);
  const times = [...sources.map(x => kept.get(x.id)!.answered ?? 0), world?.answered ?? 0];
  // Only sources with a story to show, so no choice on the page is empty.
  return { articles, sources: [...new Set(articles.flatMap(a => [a.source, ...a.also]))],
    // When a source last answered, and how many of those asked did so in the last half hour.
    checkedAt: Math.max(...times), asked: sources.length, answering: sources.filter(x => Date.now() - (kept.get(x.id)!.answered ?? 0) < 30 * MINUTE).length };
}
