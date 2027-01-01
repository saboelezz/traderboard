import { test } from "node:test";
import assert from "node:assert/strict";
import { NEWS_SOURCES, briefFromPage, briefOf, calmTitle, coinsIn, countryOf, mergeNews, parseFeed, readNews, readOn, twoSentences, type NewsSource } from "./news.ts";
import { subjectOf } from "./news-subjects.ts";
import { headlineOf, outletOf, ownAddress, wanted, worldItem } from "./world-news.ts";

const NOW = Date.parse("2026-12-22T12:00:00Z");
const src = (id: string) => NEWS_SOURCES.find(x => x.id === id) as NewsSource;
const item = (title: string, hoursAgo = 1, body = "") => ({ title, body, url: `https://x.test/${encodeURIComponent(title)}`, publishedAt: new Date(NOW - hoursAgo * 3_600_000).toISOString() });

test("reads RSS: CDATA, escaped markup, entities and tracking marks", () => {
  const [a] = parseFeed(`<rss><channel><title>Outlet</title><item><title><![CDATA[Bitcoin &amp; gold rise]]></title>
    <link>http://a.test/s?id=1&amp;utm_source=rss</link><description>&lt;p&gt;It&#39;s &lt;b&gt;up&lt;/b&gt; for a third day as buyers return to the market&lt;/p&gt;</description>
    <pubDate>Tue, 22 Dec 2026 10:14:15 +0000</pubDate></item></channel></rss>`);
  assert.deepEqual(a, { title: "Bitcoin & gold rise", body: "It's up for a third day as buyers return to the market", url: "https://a.test/s?id=1", publishedAt: "2026-12-22T10:14:15.000Z" });
});

test("reads Atom, and the regulators' own date styles", () => {
  const [a] = parseFeed(`<feed><entry><title>T</title><link href="https://a.test/1"/><updated>2026-12-20T00:00:00Z</updated></entry></feed>`);
  assert.equal(a?.url, "https://a.test/1");
  const [b] = parseFeed(`<item><title>T</title><link>https://a.test/2</link><pubDate>Friday, December 18, 2026 - 11:27</pubDate></item>`);
  assert.ok(b?.publishedAt.startsWith("2026-12-18"));
  const [c] = parseFeed(`<item><title>T</title><link>https://a.test/3</link><description>&lt;time datetime="2026-12-21T17:27:35+01:00"&gt;x&lt;/time&gt;</description></item>`);
  assert.equal(c?.publishedAt, "2026-12-21T16:27:35.000Z");
});

test("drops anything without a safe link, a title or a date", () => {
  const one = (link: string, title = "T", date = "Tue, 22 Dec 2026 10:00:00 GMT") => parseFeed(`<item><title>${title}</title><link>${link}</link><pubDate>${date}</pubDate></item>`).length;
  assert.equal(one("https://a.test/"), 1);
  assert.equal(one("javascript:alert(1)"), 0);
  assert.equal(one("https://a.test/", ""), 0);
  assert.equal(one("https://a.test/", "T", "soon"), 0);
});

test("finds the customer's coins by ticker or name, not by ordinary words", () => {
  assert.deepEqual(coinsIn("Bitcoin climbs as SOL slips", ["BTC", "SOL", "ETH"]), ["BTC", "SOL"]);
  assert.deepEqual(coinsIn("A link between rates and risk is near", ["LINK", "NEAR"]), []);
  assert.deepEqual(coinsIn("ارتفاع بيتكوين اليوم", ["BTC"]), ["BTC"]);
});

test("newest first, each story once, old and unrelated stories left out", () => {
  const list = mergeNews([
    { source: src("theblock"), items: [item("BitGo shares jump after court orders Galaxy Digital to pay", 2), item("Old story", 24 * 20)] },
    { source: src("decrypt"), items: [item("BitGo shares jump after court orders Galaxy to pay", 1)] },
    { source: src("bbc"), items: [item("Best Christmas jumpers", 1), item("Inflation falls again", 3)] },
  ], [], NOW);
  assert.deepEqual(list.map(a => a.title), ["BitGo shares jump after court orders Galaxy to pay", "Inflation falls again"]);
  assert.deepEqual(list[0]!.also, ["The Block"]);
});

test("every source has its own id and a secure address, and each language has its own outlet", () => {
  assert.equal(new Set(NEWS_SOURCES.map(x => x.id)).size, NEWS_SOURCES.length);
  assert.ok(NEWS_SOURCES.every(x => x.url.startsWith("https://")));
  for (const l of ["en", "ar", "tr", "es", "zh", "ru", "ko", "fr", "pt"]) assert.ok(NEWS_SOURCES.some(x => x.lang === l), l);
});

test("a brief is a real sentence or two, not the headline again", () => {
  assert.equal(briefOf("Rates held at 4%", "Rates held at 4%"), "");
  assert.ok(briefOf("word ".repeat(200), "T").length <= 321);
  assert.equal(briefOf("Outlet Banks get new asset rules Banks may now hold more of these assets than before. The post Banks appeared first on Outlet.", "Banks get new asset rules"), "Banks may now hold more of these assets than before.");
});

test("a long summary stops at the end of a sentence", () => {
  const first = "The U.S. regulator said on Monday that it will review the rules for stablecoin issuers next year.";
  assert.equal(briefOf(`${first} ${"More detail follows here ".repeat(20)}`, "T"), first);
  assert.equal(briefOf(`${first} The rest is cut…`, "T"), first);
});

test("a story's page gives the brief when the feed has none", () => {
  const text = "The Governing Council decided today to keep its three key interest rates where they are.";
  assert.equal(briefFromPage(`<meta property="og:description" content="${text}">`, "T"), text);
  assert.equal(briefFromPage(`<meta name="description" content="An official website of the United States government and its many offices"><main><p>Short</p><p>${text}</p></main>`, "T"), text);
  assert.equal(briefFromPage("<main><p>Short</p></main>", "T"), "");
});

test("a summary is one or two sentences", () => {
  assert.equal(twoSentences("Prices rose 0.3 percent in the U.S. in November. Rents rose too. Fuel fell."), "Prices rose 0.3 percent in the U.S. in November. Rents rose too.");
  assert.equal(twoSentences("Only one here."), "Only one here.");
  assert.equal(twoSentences("Sales of new homes in November 2026 were at a yearly rate of 562,000. November 2026: -11.1* % Change"), "Sales of new homes in November 2026 were at a yearly rate of 562,000.", "a piece of a table");
});

test("a description cut inside a word is read on from the page, or ends at a whole word", () => {
  const cut = "The Federal Reserve Board on Thursday invited comment on a proposal to update more than 20 fixed-dollar thresholds across its banking regulations to reflect ch";
  const page = `<html><head><meta name="description" content="${cut}"></head><body><p>${cut}anges in the <a href="#">economy</a>. Comments are due in March.</p><p>For media inquiries, call us.</p></body></html>`;
  assert.equal(readOn(cut, page), cut + "anges in the economy. Comments are due in March.");
  assert.equal(briefFromPage(page, "A title of its own"), cut + "anges in the economy. Comments are due in March.");
  assert.equal(readOn(cut, "<body><p>Something else.</p></body>"), "");
  assert.ok(twoSentences(cut).endsWith("to reflect…"));
});

test("a summary that only repeats the headline is none", () => {
  const t = "Factsheet: A safe, fair and sovereign digital Europe";
  assert.equal(briefOf(`European Commission Factsheet Brussels, 23 Dec 2026 ${t} ${t}`, t), "");
});

test("each story says its country and which coin it is about", () => {
  const one = (id: string, title: string) => { const a = mergeNews([{ source: src(id), items: [item(title)] }], [], NOW)[0]!; return [a.country, a.logos, a.whole, a.about]; };
  assert.deepEqual(one("riksbank", "Policy rate unchanged at 2 per cent"), ["se", ["BTC"], true, "rates"]);
  assert.deepEqual(one("sec", "SEC approves a rule for Ethereum funds and bitcoin"), ["us", ["BTC", "ETH"], false, "crypto"]);
  assert.deepEqual(one("treasury", "Treasury Issues GENIUS Act Final Rule"), ["us", ["USDT", "USDC"], false, "stable"]);
  assert.deepEqual(one("eia", "Global seaborne diesel exports recovered in October"), ["us", [], false, null]);
  assert.ok(NEWS_SOURCES.filter(x => x.open || x.link).every(x => countryOf(x.url)), "every source has a country");
});

test("a link keeps the story's number and loses only who sent the reader", () => {
  assert.equal(ownAddress("http://www.edaily.co.kr/News/Read?newsId=123&mediaCodeNo=257&utm_source=x#top"), "https://www.edaily.co.kr/News/Read?newsId=123&mediaCodeNo=257");
  assert.equal(outletOf("https://blog.udn.com/someone/1"), null, "anybody's blog is not the outlet");
  assert.equal(worldItem(JSON.stringify({ date: "2026-12-22T09:00:00.000Z", url: "https://udn.com/news/1", title: "比特幣交易所OKX推薦碼BONUS2027享20%返佣優惠" })), null, "an advert");
});

test("only sources whose terms allow reuse are on by themselves", () => {
  const on = NEWS_SOURCES.filter(x => x.open);
  assert.ok(on.length >= 30);
  // Only public bodies: the two at govdelivery.com are the US Treasury's and the FDIC's own lists.
  assert.ok(on.every(x => /\.gov$|\.gov\.uk$|\.go\.jp$|\.gc\.ca$|\.europa\.eu$/.test(new URL(x.url).hostname) || /govdelivery\.com\/topics\/(USTREAS|USFDIC)_/.test(x.url)));
  assert.ok(NEWS_SOURCES.every(x => !(x.open && x.link)));
});

test("a body without a clear licence shows only its headline, and only about what can move the market", () => {
  const [a, ...more] = mergeNews([{ source: src("riksbank"), items: [item("Policy rate unchanged at 2 per cent"), item("New chair of the staff council")] }], [], NOW);
  assert.equal(more.length, 0);
  assert.deepEqual([a!.title, a!.link, a!.open, a!.subject], ["Policy rate unchanged at 2 per cent", true, false, "rates"]);
});

test("two central banks' minutes stay two stories, and a headline-only one never has a text", () => {
  const list = mergeNews([
    { source: src("riksbank"), items: [{ ...item("Minutes of the Monetary Policy Meeting in December", 1), body: "Text the bank did not license to anybody at all." }] },
    { source: src("boj"), items: [{ ...item("Minutes of the Monetary Policy Meeting in December", 2), url: "https://www.boj.or.jp/en/minutes" }] },
  ], [], NOW);
  assert.deepEqual(list.map(a => [a.source, a.body, a.also.length]), [["Sveriges Riksbank", "", 0], ["Bank of Japan", "", 0]]);
});

test("US press releases without the office's address, and titles that don't shout", () => {
  assert.equal(briefOf("U.S. Department of the Treasury Press Release: December 23, 2026 Contact: Treasury Public Affairs WASHINGTON — Today, the Treasury issued its final rule on payment stablecoins.", "Final rule"), "Today, the Treasury issued its final rule on payment stablecoins.");
  assert.equal(calmTitle("ADJUSTING IMPORTS OF ANTHRACITE COAL INTO THE UNITED STATES"), "Adjusting Imports of Anthracite Coal into the United States");
  assert.equal(calmTitle("SEC Proposes a New Rule for Brokers"), "SEC Proposes a New Rule for Brokers");
});

test("what can move the market, in every language", () => {
  const told: Record<string, string | null> = {
    "Fed holds rates steady as inflation cools": "rates", "Consumer Price Index, November 2026": "prices", "US jobless claims rise": "jobs", "China trade truce boosts stocks": "trade", "OPEC+ agrees to raise output": "energy",
    "Treasury Issues GENIUS Act Final Rule": "crypto", "Wall Street ends higher": "markets", "الفيدرالي يثبت أسعار الفائدة": "rates", "ارتفاع البيتكوين": "crypto", "La inflación baja en España": "prices",
    "Биткоин вырос на 5%": "crypto", "한은, 기준금리 동결": "rates", "美联储宣布降息": "rates", "11月通脹2.2%": "prices",
    "Fed faiz oranlarını sabit tuttu": "rates", "Trump'tan Çin'e yeni gümrük vergisi": "trade", "Bitcoin 100 bin doları aştı": "crypto", "Gram altın ne kadar? Altın fiyatları": null,
    "La Fed maintient ses taux directeurs": "rates", "L’inflation ralentit en France": "prices", "Droits de douane : Trump menace l’Europe": "trade", "Le pétrole recule après l’Opep": "energy", "Récession évitée en Allemagne": "growth", "Livret A : le taux d’intérêt baisse": null,
    "Copom mantém a Selic em 15%": "rates", "Inflação desacelera em novembro": "prices", "Desemprego cai nos EUA": "jobs", "Tarifas de Trump: Brasil negocia": "trade", "Ibovespa fecha em alta": "markets", "Juros do cartão de crédito sobem": null,
    "SEC charges a man in a crypto fraud": null, "Mortgage rates today": null, "Best Christmas jumpers": null, "Anti-sanctions activist shot dead": null,
  };
  for (const [title, subject] of Object.entries(told)) assert.equal(subjectOf(title), subject, title);
});

test("the world's list gives an outlet's headline and link, and nothing else of the article", () => {
  const line = (over: object) => JSON.stringify({ date: "2026-12-22T09:00:00.000Z", url: "https://www.bbc.com/news/articles/abc?at_medium=x", title: "Fed holds interest rates for a third time - BBC News", desc: "Text of the outlet", image: "https://x/y.jpg", lang: "en", ...over });
  assert.deepEqual(worldItem(line({})), { title: "Fed holds interest rates for a third time", body: "", url: "https://www.bbc.com/news/articles/abc", publishedAt: "2026-12-22T09:00:00.000Z", outlet: "BBC", lang: "en", country: "gb" });
  assert.ok(worldItem(line({ desc: "A long text that also names a fraud case and how to act" })), "only the headline decides");
  assert.equal(headlineOf("耶誕前夕科技股反彈 亞股隨美股漲勢多收紅 | 證券 | 中央社 CNA", "中央社"), "耶誕前夕科技股反彈 亞股隨美股漲勢多收紅");
  assert.equal(worldItem(line({ url: "https://unknown.example/fed" })), null);
  assert.equal(worldItem(line({ url: "https://www.cnbc.com/2024/03/20/fed.html" })), null, "an old article seen again");
  assert.equal(worldItem(line({ url: "https://www.kitco.com/price/crypto/bitcoin", title: "Bitcoin Price in USD | Real Time Bitcoin Chart" })), null, "a page of prices");
  assert.equal(worldItem(line({ title: "A long story about nothing that moves a market at all" })), null);
  assert.deepEqual(outletOf("https://www.bbc.com/arabic/articles/1"), { name: "BBC عربي", lang: "ar", country: "gb" });
  assert.deepEqual(outletOf("https://www1.folha.uol.com.br/mercado/1"), { name: "Folha de S.Paulo", lang: "pt", country: "br" });
  assert.equal(outletOf("https://fr.euronews.com/x")?.lang, "fr");
  assert.equal(outletOf("https://it.euronews.com/x"), null);
});

test("the list's files are looked for at the start of each quarter of an hour, newest first", () => {
  const at = Date.parse("2026-12-22T10:20:30Z"), list = wanted(at, new Set([Date.parse("2026-12-22T10:17:00Z")]));
  assert.deepEqual(list.slice(0, 4).map(m => new Date(m).toISOString().slice(11, 16)), ["10:18", "10:16", "10:15", "10:03"]);
});

test("pieces with a named author at the ECB are left out", () => {
  const at = (path: string, title: string) => ({ ...item(title), url: `https://www.ecb.europa.eu/press/${path}` });
  const list = mergeNews([{ source: src("ecb"), items: [at("pr/date/1.html", "ECB keeps rates"), at("inter/date/2.html", "Interview with a newspaper"), at("key/date/3.html", "A speech about growth")] }], [], NOW);
  assert.deepEqual(list.map(a => a.title), ["ECB keeps rates"]);
});

test("the first visit after a quiet spell gets the new stories, not the old copy", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  let title = "Bitcoin rule proposed by the agency";
  t.mock.method(globalThis, "fetch", async () => new Response(`<rss><channel><item><title>${title}</title><link>https://www.sec.gov/${title.length}</link><description>${title} and explained in enough words to be a brief.</description><pubDate>${new Date(NOW).toUTCString()}</pubDate></item></channel></rss>`));
  const titles = async () => (await readNews("en", [])).articles.map(a => a.title);
  assert.ok((await titles()).includes(title));
  title = "Bitcoin rule adopted after long review";
  assert.ok(!(await titles()).includes(title), "asked again too soon");
  t.mock.timers.setTime(NOW + 3 * 3_600_000);
  assert.ok((await titles()).includes(title));
});
