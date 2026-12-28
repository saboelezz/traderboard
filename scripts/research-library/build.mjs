#!/usr/bin/env node
// Builds the research library (artifacts/api-server/src/lib/research-library.json).
//
//   node scripts/research-library/build.mjs              core studies + search Crossref
//   node scripts/research-library/build.mjs --core-only  only the core studies, no network
//
// Core studies are the ones in docs/RESEARCH_LIBRARY.md, read closely, with their one-line
// finding. The rest come from Crossref, the official registry of DOIs (https://www.crossref.org),
// which is free and needs no key: for each topic below, the most relevant works whose title is
// on topic and that others have cited. Every searched record keeps its DOI so anyone can check
// it. Abstracts are not copied (publishers own them). Answers are kept in .cache/ so a second
// run only asks for what is new; delete that folder to refresh citation counts.

import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { plainText, relevant } from "./relevance.mjs";
import { withStrategies } from "./strategies.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const OUT = join(root, "artifacts/api-server/src/lib/research-library.json");
const CACHE = join(here, ".cache");
const API = "https://api.crossref.org/works";
const CORE_ONLY = process.argv.includes("--core-only");
const PER_TOPIC = 22;
/** Not works in their own right. */
const SKIP = /^(retract|erratum|corrigend|correction|expression of concern|book review|review of|comment on|reply to|editorial|index|introduction$|preface)|\b(retracted|book review)\b/i;
/** Fewer citations than this, and a searched work is left out (core studies are always kept). */
const MIN_CITED = 10;

/** stream → topics. `must` is tested on the title, so a broad search can't drift off topic. */
const STREAMS = {
  biases: [
    { id: "overview", q: "behavioral finance review", must: /behavio(u)?ral finance|investor psychology|psychology and finance/i },
    { id: "loss_aversion", q: "loss aversion prospect theory", must: /loss aversion|prospect theory|loss-averse/i },
    { id: "disposition", q: "disposition effect", must: /disposition effect|realiz(e|ing|ation) (gains|losses)|sell(ing)? winners/i, habit: "held_losers" },
    { id: "after_loss", q: "house money effect break-even prior outcomes risk taking", must: /house money|break-even|prior (gains|losses|outcomes)|after (a )?loss|losses? and risk|chasing losses/i, habit: "bigger_after_loss" },
    { id: "overconfidence", q: "overconfidence investors trading", must: /overconfiden/i, habit: "busy_days" },
    { id: "overtrading", q: "excessive trading individual investors", must: /excessive trading|overtrad|trading frequency|trade too much|turnover/i, habit: "busy_days" },
    { id: "lottery", q: "lottery stocks gambling investors", must: /lotter|gambl/i, habit: "lottery" },
    { id: "attention", q: "investor attention buying behavior", must: /attention|glitter|salien/i, habit: "chasing" },
    { id: "anchoring", q: "anchoring bias investors", must: /anchor/i },
    { id: "mental_accounting", q: "mental accounting", must: /mental accounting|narrow framing/i },
    { id: "extrapolation", q: "extrapolation expectations past returns investors", must: /extrapolat|recency|hot hand|gambler'?s fallacy|past returns/i },
    { id: "myopic", q: "myopic loss aversion evaluation period investors", must: /myopic/i },
    { id: "confirmation", q: "confirmation bias investors information", must: /confirmation bias|confirmatory|selective exposure|motivated reasoning/i },
    { id: "sunk_cost", q: "sunk cost escalation of commitment", must: /sunk[- ]cost|escalat(ion|ing) (of )?commitment/i },
    { id: "illusion_control", q: "illusion of control trading investment", must: /illusions? of (control|knowledge)|unrealistic perceptions/i },
    { id: "self_attribution", q: "self-attribution bias investors", must: /self-attribution|biased attribution|self-serving/i },
    { id: "status_quo", q: "status quo bias inertia investors endowment effect", must: /status quo|inertia|endowment effect/i },
    { id: "familiarity", q: "home bias familiarity local bias investors", must: /home bias|familiarity|local bias/i },
    { id: "framing", q: "framing effects risky choice financial decisions", must: /framing/i },
    { id: "hindsight", q: "hindsight bias investors", must: /hindsight/i },
    { id: "ostrich", q: "ostrich effect information avoidance investors", must: /ostrich|information avoidance|avoiding information/i },
    { id: "round_numbers", q: "round numbers price clustering traders", must: /round number|price clustering|psychological barrier/i },
    { id: "representativeness", q: "representativeness heuristic availability investors", must: /representativeness|availability (heuristic|bias)/i },
    { id: "ambiguity", q: "ambiguity aversion investors portfolio choice", must: /ambiguity/i },
  ],
  emotions: [
    { id: "emotion_decisions", q: "emotions financial decision making", must: /emotion|affect|feeling/i },
    { id: "mood", q: "investor mood stock returns", must: /mood|sunshine|weather|daylight|sports/i },
    { id: "sleep", q: "sleep deprivation risk taking decision", must: /sleep/i, habit: "late_night" },
    { id: "stress", q: "stress hormones financial risk taking traders", must: /stress|cortisol|hormon|testosterone/i },
    { id: "physiology", q: "traders physiological responses neuroeconomics risk", must: /physiolog|heart rate|neural|brain|neuro/i },
    { id: "impulsivity", q: "impulsivity self-control financial decisions", must: /impuls|self-control|willpower/i },
    { id: "emotion_regulation", q: "emotion regulation decision making", must: /emotion regulation|reappraisal|regulat(e|ing) emotion/i },
    { id: "fear", q: "fear anxiety financial risk taking", must: /fear|anxiety|panic|regret/i },
    { id: "fomo", q: "fear of missing out investors cryptocurrency", must: /missing out|fomo/i, habit: "chasing" },
    { id: "sensation_seeking", q: "sensation seeking trading entertainment investors", must: /sensation[- ]seeking|entertainment|thrill|excitement/i },
    { id: "trading_addiction", q: "problem gambling day trading cryptocurrency addiction", must: /(trad|crypto|invest|stock|speculat).*(addict|gambl)|(addict|gambl).*(trad|crypto|invest|stock|speculat)/i },
    { id: "fatigue", q: "decision fatigue ego depletion risk taking", must: /fatigue|depletion|tired/i, habit: "late_night" },
    { id: "time_pressure", q: "time pressure risky decision making", must: /time pressure/i },
    { id: "personality", q: "personality traits investors risk taking trading", must: /personality|big five|narcissis/i },
    { id: "gender", q: "gender differences financial risk taking investors", must: /gender|women|sex differences/i },
  ],
  markets: [
    { id: "retail_performance", q: "individual investors trading performance", must: /individual investor|retail investor|household|small investor/i },
    { id: "day_trading", q: "day traders profitability", must: /day trad/i },
    { id: "crypto_behavior", q: "cryptocurrency investors behavior", must: /crypto|bitcoin|digital currenc/i },
    { id: "crypto_bubbles", q: "bitcoin bubble speculation", must: /(crypto|bitcoin).*(bubble|specul|price)|(bubble|specul).*(crypto|bitcoin)/i },
    { id: "sentiment", q: "investor sentiment stock returns", must: /sentiment/i },
    { id: "noise_traders", q: "noise trader risk", must: /noise trad/i },
    { id: "crashes", q: "panic selling investors market crash financial crisis behavior", must: /panic|crash|crisis/i },
    { id: "momentum", q: "momentum overreaction underreaction investors", must: /momentum|overreact|underreact/i },
    { id: "crypto_returns", q: "cryptocurrency returns volatility risk factors", must: /(crypto|bitcoin).*(return|volatil|risk)|(return|volatil|risk).*(crypto|bitcoin)/i },
    { id: "learning", q: "investors learn trading experience", must: /learn|experience/i },
  ],
  fixes: [
    { id: "debiasing", q: "debiasing decision making", must: /debias|reduc(e|ing) bias|correct(ing)? bias/i },
    { id: "implementation_intentions", q: "implementation intentions goal achievement", must: /implementation intention|if-then plan/i },
    { id: "self_monitoring", q: "monitoring goal progress feedback", must: /monitor|feedback|journal|self-track|goal progress/i },
    { id: "financial_literacy", q: "financial literacy investment decisions", must: /financial literacy|financial education|financial knowledge/i },
    { id: "nudges", q: "nudge choice architecture investors", must: /nudg|choice architecture|default/i },
    { id: "commitment", q: "commitment devices self-control", must: /commitment|precommit/i },
    { id: "expertise", q: "professional traders expertise decision making", must: /professional|expert|trader/i },
    { id: "goal_setting", q: "goal setting performance self-regulation", must: /goal[- ]setting|goal pursuit|self-regulat/i },
    { id: "habits", q: "habit formation breaking habits behavior change", must: /habit/i },
    { id: "checklists", q: "checklist decision errors reduce", must: /checklist/i },
    { id: "mindfulness", q: "mindfulness decision making bias", must: /mindful|meditat/i },
    { id: "disclosure", q: "risk warnings disclosure retail investors", must: /disclos|warning|risk information/i },
    { id: "cooling_off", q: "cooling-off delay waiting period decisions gambling break", must: /cooling[- ]off|waiting period|breaks? in play|delay(ed|ing)? (choice|decision)|sleep on it/i, habit: "quick_after_loss" },
  ],
  social: [
    { id: "herding", q: "herding behavior investors", must: /herd/i, habit: "chasing" },
    { id: "trading_apps", q: "online trading retail investors app", must: /robinhood|gamif|online trad|internet|mobile trad|trading app/i },
    { id: "social_trading", q: "social trading platform performance", must: /social trading|copy trading|trading platform/i },
    { id: "social_media", q: "social media investors stock message boards twitter returns", must: /social media|twitter|message board|reddit|stocktwits|influencer|tweets?/i },
    { id: "peers", q: "peer effects social interaction investors trading", must: /peer|social interaction|word[- ]of[- ]mouth|neighbo(u)?r|social network|social influence/i },
    { id: "pump_dump", q: "pump and dump cryptocurrency manipulation", must: /pump|manipulat|scam|fraud/i },
    { id: "news", q: "news media coverage investors trading", must: /\bnews\b|media coverage|the media|press\b/i },
  ],
  risk: [
    { id: "leverage", q: "leverage retail traders margin", must: /leverage|margin trad/i },
    { id: "stop_loss", q: "stop-loss rules trading", must: /stop-loss|stop loss|trading rule/i },
    { id: "trading_costs", q: "transaction costs individual investors trading performance", must: /(transaction|trading) costs?|commissions?|trading fees/i, habit: "busy_days" },
    { id: "diversification", q: "under-diversification individual investors portfolio concentration", must: /diversif|concentrat/i },
    { id: "options", q: "retail investors options trading performance", must: /options? (trad|market|invest)|derivatives? (trad|market)|retail.*(option|derivative|warrant)/i },
    { id: "time_of_day", q: "intraday time of day trading behavior", must: /time[- ]of[- ](the[- ])?day|intraday|overnight|morning|afternoon|circadian/i, habit: "late_night" },
    { id: "calendar_effects", q: "weekend effect day of the week returns", must: /weekend|day[- ]of[- ]the[- ]week|monday|holiday|calendar (effect|anomal)|seasonal/i },
    { id: "risk_taking", q: "individual investors risk tolerance risk taking behavior", must: /risk (tolerance|taking|perception|attitude|appetite|preference)/i },
    { id: "position_sizing", q: "bet sizing Kelly criterion optimal position size", must: /kelly|bet(ting)? siz|position siz|optimal (bet|growth)/i },
    { id: "futures_traders", q: "futures traders individual performance behavior", must: /futures trad|currency trad|forex|foreign exchange trad|futures market/i },
  ],
};

const BOOK_QUERIES = ["behavioral finance", "psychology of trading", "investor psychology", "judgment under uncertainty heuristics biases", "speculative bubbles manias", "decision making under risk"];
const BOOK_MUST = /behavio(u)?r|psycholog|judgment|decision|investor|trad|irrational|bias|speculat|bubble|mania|greed|fear|thinking|nudge|misbehav|animal spirits|market/i;
/** Well-known books looked up by title; only ones Crossref knows are kept. */
const BOOK_TITLES = [
  "Thinking, fast and slow", "Beyond greed and fear", "Irrational exuberance", "Nudge: Improving decisions about health, wealth, and happiness",
  "Misbehaving: The making of behavioral economics", "Animal spirits: How human psychology drives the economy", "Adaptive markets",
  "Inefficient markets: An introduction to behavioral finance", "Advances in behavioral finance", "Judgment under uncertainty: Heuristics and biases",
  "The psychology of trading", "Choices, values, and frames", "Behavioral finance: Investors, corporations, and markets",
  "Manias, panics and crashes", "Noise: A flaw in human judgment", "Predictably irrational", "Fooled by randomness",
];

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(params) {
  const url = `${API}?${new URLSearchParams({ select: "DOI,title,author,issued,container-title,type,is-referenced-by-count,publisher", ...params })}`;
  const file = join(CACHE, createHash("sha1").update(url).digest("hex") + ".json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  let status = 0;
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url, { headers: { "User-Agent": "research-library-builder/1.0" } }).catch(() => null);
    status = r?.status ?? 0;
    if (r?.ok) {
      const items = (await r.json()).message.items;
      mkdirSync(CACHE, { recursive: true });
      writeFileSync(file, JSON.stringify(items));
      await sleep(1200);
      return items;
    }
    // Crossref allows one search at a time, about one a second; wait as long as it asks.
    await sleep(Math.max(Number(r?.headers.get("retry-after") ?? 0) * 1000, 3000 * 2 ** i));
  }
  throw new Error(`Crossref did not answer (${status}): ${url}`);
}

const clean = s => plainText((Array.isArray(s) ? s[0] : s) ?? "");
const yearOf = w => w.issued?.["date-parts"]?.[0]?.[0] ?? null;
const marketOf = title =>
  /crypto|bitcoin|ethereum|digital currenc|blockchain/i.test(title) ? "crypto"
  : /futures|forex|foreign exchange|currency trad|options? trad|derivative/i.test(title) ? "futures"
  : /stock|equity|equities|share|investor|portfolio|fund|market/i.test(title) ? "stocks"
  : /experiment|laborator|lab\b/i.test(title) ? "lab" : "general";
const BOOK_TYPES = new Set(["book", "monograph", "edited-book", "reference-book", "book-chapter"]);
const kindOf = (w, title) => (BOOK_TYPES.has(w.type) ? "book" : /\b(review|survey|meta-analy)/i.test(title) ? "review" : "study");

function record(w, stream, topic, extra = {}) {
  const title = clean(w.title);
  const names = (w.author ?? []).map(a => [a.given, a.family].filter(Boolean).join(" ") || a.name).filter(Boolean);
  return {
    id: w.DOI.toLowerCase(),
    doi: "https://doi.org/" + w.DOI,
    title,
    authors: names.slice(0, 3),
    more: names.length > 3,
    year: yearOf(w),
    venue: clean(w["container-title"]) || clean(w.publisher) || null,
    kind: kindOf(w, title),
    cited: w["is-referenced-by-count"] ?? 0,
    stream, topic,
    market: marketOf(title),
    core: false,
    ...extra,
  };
}

const lib = new Map();
const seenTitle = new Set();
const titleKey = t => t.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60);
const addUnique = r => {
  const k = titleKey(r.title);
  if (!r.title || seenTitle.has(k) || lib.has(r.id)) return false;
  seenTitle.add(k);
  lib.set(r.id, r);
  return true;
};

// 1. Studies read closely (docs/RESEARCH_LIBRARY.md); their DOI is looked up in Crossref.
const SECTION = {
  1: ["biases", "loss_aversion"], 2: ["biases", "disposition", "held_losers"], 3: ["biases", "after_loss", "bigger_after_loss"],
  4: ["biases", "overtrading", "busy_days"], 5: ["biases", "after_loss", "quick_after_loss"], 6: ["biases", "attention", "chasing"],
  7: ["emotions", "emotion_decisions"], 8: ["markets", "leverage"], 9: ["markets", "learning"], 10: ["fixes", "self_monitoring"],
  11: ["markets", "crypto_behavior"], 12: ["biases", "overview"],
  14: ["biases", "myopic"], 15: ["biases", "overconfidence", "busy_days"], 16: ["biases", "sunk_cost"], 17: ["emotions", "sensation_seeking"],
  18: ["social", "peers"], 19: ["risk", "diversification"], 20: ["biases", "round_numbers"], 21: ["biases", "extrapolation"],
  22: ["biases", "ostrich"], 23: ["biases", "confirmation"], 24: ["social", "trading_apps"], 25: ["emotions", "fatigue"],
  26: ["risk", "stop_loss"], 27: ["social", "pump_dump", "chasing"], 28: ["emotions", "emotion_decisions"], 29: ["risk", "options"],
};
const MARKET = { S: "stocks", C: "crypto", F: "futures", L: "lab", R: "general", Theory: "general" };
const doc = readFileSync(join(root, "docs/RESEARCH_LIBRARY.md"), "utf8");
let section = 0;
const coreRows = [];
for (const line of doc.split("\n")) {
  const h = line.match(/^## (\d+)\./);
  if (h) { section = Number(h[1]); continue; }
  const m = line.match(/^\| (.+?) \((\d{4})[a-z]?\)\. "(.+?)\.?" (?:\*(.+?)\*.*?|([^|*]+?)) \| (.+?) \| \*{0,2}([A-Za-z]+)[^|]*\|$/);
  if (m && SECTION[section]) coreRows.push({ who: m[1], year: Number(m[2]), title: m[3], venue: m[4] ?? m[5], found: m[6].replace(/\*/g, ""), code: m[7], section, doi: line.match(/https:\/\/doi\.org\/([^)\s]+)/)?.[1] ?? null });
}
console.log(`core rows in RESEARCH_LIBRARY.md: ${coreRows.length}`);
let coreFound = 0;
/** Core rows that name their DOI are fetched together in one request. */
const byDoi = new Map();
if (!CORE_ONLY) {
  const dois = coreRows.map(c => c.doi).filter(Boolean);
  for (let i = 0; i < dois.length; i += 20) {
    const works = await get({ filter: dois.slice(i, i + 20).map(d => `doi:${d}`).join(","), rows: "20" });
    for (const w of works) byDoi.set(w.DOI.toLowerCase(), w);
  }
  console.log(`core with their own DOI: ${byDoi.size} of ${dois.length}`);
}
for (const c of coreRows) {
  const [stream, topic, habit] = SECTION[c.section];
  const extra = { core: true, found: c.found, market: MARKET[c.code] ?? "general", ...(habit ? { habit } : {}) };
  let hit = null;
  if (!CORE_ONLY && c.doi) {
    const w = byDoi.get(c.doi.toLowerCase());
    // The free working-paper record may carry the draft's year and publisher; show the published ones.
    if (w) hit = { ...w, "container-title": [c.venue], type: "journal-article" };
  } else if (!CORE_ONLY) {
    const hits = await get({ "query.bibliographic": `${c.title} ${c.who.split(/[ ,&]/)[0]}`, rows: "5" });
    const want = titleKey(c.title).slice(0, 25);
    hit = hits.find(w => w.title && titleKey(clean(w.title)).startsWith(want) && Math.abs((yearOf(w) ?? 0) - c.year) <= 3) ?? null;
  }
  if (hit) { coreFound++; addUnique({ ...record(hit, stream, topic), ...extra, year: c.year }); }
  else addUnique({ id: "core-" + `${c.who}-${c.year}`.replace(/\W+/g, "-").toLowerCase(), doi: null, title: c.title, authors: [c.who], more: false,
    year: c.year, venue: c.venue, kind: "study", cited: 0, stream, topic, ...extra });
}
console.log(`core with a DOI from Crossref: ${coreFound}`);

if (!CORE_ONLY) {
  // 2. Each topic: the most relevant on-topic works that others have cited.
  const TYPES = "type:journal-article,type:book,type:monograph,type:edited-book,type:book-chapter";
  for (const [stream, topics] of Object.entries(STREAMS)) {
    for (const t of topics) {
      let kept = 0;
      for (let offset = 0; offset < 400 && kept < PER_TOPIC; offset += 100) {
        const works = await get({ "query.bibliographic": t.q, filter: TYPES, rows: "100", offset: String(offset) });
        for (const w of works) {
          if (kept >= PER_TOPIC) break;
          const title = clean(w.title);
          if (!title || (w["is-referenced-by-count"] ?? 0) < MIN_CITED || !t.must.test(title) || SKIP.test(title) || !relevant(title, stream, t.id)) continue;
          if (addUnique(record(w, stream, t.id, t.habit ? { habit: t.habit } : {}))) kept++;
        }
      }
      console.log(`${stream}/${t.id}: ${kept}`);
    }
  }

  // 3. Books.
  for (const q of BOOK_QUERIES) {
    const works = await get({ "query.bibliographic": q, filter: "type:book,type:monograph,type:edited-book", rows: "60" });
    let kept = 0;
    for (const w of works) {
      const title = clean(w.title);
      if (kept < 8 && title && (w["is-referenced-by-count"] ?? 0) >= 20 && BOOK_MUST.test(title) && relevant(title, "biases", "books") && addUnique({ ...record(w, "biases", "books"), kind: "book" })) kept++;
    }
  }
  for (const title of BOOK_TITLES) {
    const works = await get({ "query.bibliographic": title, filter: "type:book,type:monograph,type:edited-book", rows: "5" });
    const want = titleKey(title.split(":")[0]);
    const hit = works.find(w => w.title && titleKey(clean(w.title)).startsWith(want.slice(0, 18)));
    if (hit) addUnique({ ...record(hit, "biases", "books"), kind: "book" });
  }
}

// 4. The works behind the strategies. Some of them are found by the searches above, so without a search they are not all there.
const items = CORE_ONLY ? [...lib.values()] : withStrategies([...lib.values()]);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ built: new Date().toISOString().slice(0, 10), source: CORE_ONLY ? "docs/RESEARCH_LIBRARY.md" : "Crossref (crossref.org)", items }) + "\n");
const by = k => Object.entries(items.reduce((m, i) => ((m[i[k]] = (m[i[k]] ?? 0) + 1), m), {}));
console.log(`total ${items.length}`, by("stream"), by("kind"), `core ${items.filter(i => i.core).length}`);
