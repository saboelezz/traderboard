import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Plugin } from "vite";
import { OPEN_PAGES, pathIn } from "../src/lib/address.ts";
import { GROUPS, HABIT, HABITS, headOf, headOfAll, ONLY, otherNames, type Habit } from "../src/lib/habits.ts";
import { LANGS, type Lang } from "../src/lib/languages.ts";
import english, { type ResearchText } from "../src/lib/research-en.ts";

/**
 * What an open page says about itself before its scripts run. Apps that show a shared link read no further, and neither do all searches.
 * The build writes it into heads.json for every address, and the server puts it into the page it sends (api-server/src/lib/page-head.ts).
 * The same addresses make sitemap.xml, which robots.txt points to. A language that can be chosen (LANGS) is in both by itself.
 */
export interface Head { lang: Lang; dir: "ltr" | "rtl"; /** The same in every language. */ page: string; title?: string; about?: string; /** The title of a shared link, where it is another one. */ share?: string; /** The picture of a link preview, and what stands on it. Without one it is the English picture of index.html. */ picture?: string; says?: string; /** All that a habit's page says, in simple HTML. */ text?: string }

const SITE = "TraderBoard Beta", FRONT = ["", "what-you-get"];
/** The name of each page, and sentences that tell what it is about: all said somewhere on the site already, so lib/phrases has them in every language. */
export const TOLD: Record<string, [name: string, ...about: string[]]> = {
  "": ["A trading journal for crypto, forex and gold", "A trading journal for crypto, forex and gold", "TraderBoard turns your trading history into one clear picture: which trades followed your plan, and what your feelings did to the rest."],
  "what-you-get": ["What you get", "Your result after fees, and a calendar of every day", "Your habits, and what each one cost you", "Your strategy with kind reminders, and tests of your own rules"],
  habits: ["Trading habits", ONLY], // its title and its lines say more, see headOfAll
  "strategy-guide": ["Trading strategies", "How people trade, from the shortest trades to the longest. It explains, and never tells you what to buy."],
  library: ["Research library", "What studies and books say about trading, in plain words. Every answer links to its source."],
  about: ["About", "Your trades already hold the answers. We put them on one board, in plain words.", "This is a beta version: free to use and still growing. Your comments help shape it."],
  newsletter: ["Newsletter", "What’s new in TraderBoard, and what studies say about trading habits. Now and then by email, and never trading signals."],
  contact: ["Contact us", "How can we help?", "Choose a topic, write to us, and we’ll answer you by email."],
  privacy: ["Privacy", "Connections are read-only. We refuse any key that can withdraw money.", "No other user can see your trades.", "Delete your account and all your data at any time."],
  terms: ["Terms", "TraderBoard describes your past trades. It is for education only and is not financial advice."],
};
export const SLOGAN = "Stop losing to your emotions";
/** What the picture of a link preview says. scripts/banners.py --previews draws it in every language that can be chosen. */
export const PICTURE = "Your real opponent isn’t the market";

/** Sentences follow each other; what has no full stop is set apart by a dot, as the pages themselves do (useFront in components/Front.tsx). */
const together = (parts: string[]) => parts.reduce((all, next) => all + (/[。？]$/.test(all) ? "" : /[.!?؟]$/.test(all) ? " " : " · ") + next);

/** One language: its sentences, the library's lines (lib/library-found.ts) and the texts of the habits (lib/research-text.ts). */
interface Words { lang: Lang; say: (text: string) => string; found: (line: string) => string; tx: ResearchText }
async function wordsIn(src: string, lang: Lang, phrases: Record<string, string>): Promise<Words> {
  const own = async (folder: string) => { const file = join(src, "lib", folder, `${lang}.ts`); return existsSync(file) ? (await import(pathToFileURL(file).href)).default : undefined; };
  const say = (text: string): string => phrases[text] ?? text, lines = await own("found");
  const inWords = (v: unknown): unknown => (typeof v === "string" ? say(v) : Array.isArray(v) ? v.map(inWords) : Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, inWords(x)])));
  return { lang, say, found: line => lines?.[line] ?? say(line), tx: (await own("research")) ?? inWords(english) };
}

const safe = (text: string): string => text.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const p = (text: string) => `<p>${safe(text)}</p>`, h2 = (text: string) => `<h2>${safe(text)}</h2>`, ul = (rows: string[]) => `<ul>${rows.map(r => `<li>${r}</li>`).join("")}</ul>`;
const linkTo = ({ lang, tx }: Words, { id, at }: Habit) => `<a href="${pathIn(lang, `/habits/${at}`)}">${safe(tx.topics[id].name)}</a>`;
/** The page of a habit, and the list of all of them, word for word and in the order of pages/Habits.tsx: for searches that run no scripts, and for people while the site is on its way. */
function habitText(w: Words, habit: Habit): string {
  const { lang, say, found, tx } = w, { name, what, found: sum, how } = tx.topics[habit.id], names = otherNames(habit, say), group = GROUPS.find(g => g.ids.includes(habit.id))!;
  return [
    `<p><a href="${pathIn(lang, "/habits")}">${safe(say("Trading habits"))}</a></p><h1>${safe(name)}</h1>`,
    names.length ? p(say("Also called: {names}").replace("{names}", names.join(lang === "ar" ? "، " : lang === "zh" ? "、" : ", "))) : "", p(what),
    h2(say("One thing for next time")), p(say(habit.tip)), habit.helped ? p(`${found(habit.helped.line)} (${habit.helped.cite})`) : "",
    h2(tx.foundTitle), p(sum), ul(habit.studies.map(s => `${s.found ? `${safe(found(s.found))}<br>` : ""}<a href="${s.url}">${safe(s.title)}</a> (${safe(s.cite)})`)),
    h2(tx.howTitle), p(how), p(say(ONLY)),
    h2(say(group.name)), ul(group.ids.filter(id => id !== habit.id).map(id => linkTo(w, HABIT[id]))),
  ].join("");
}
function habitsText(w: Words): string {
  const { lang, say, tx } = w, { name, lead } = headOfAll(tx, lang, say);
  return [
    `<h1>${safe(name)}</h1>`, p(lead), ...GROUPS.map(g => h2(say(g.name)) + ul(g.ids.map(id => `${linkTo(w, HABIT[id])}<br>${safe(tx.topics[id].what)}`))),
    h2(say("Why habits matter")), ul(tx.facts.map((fact, i) => `${safe(fact)} (${safe(tx.factSources[i])})`)), h2(tx.cryptoTitle), p(tx.cryptoText), ul(tx.cryptoDiff.map(safe)), h2(tx.limitsTitle), ul(tx.limits.map(safe)),
  ].join("");
}

/** By address: "/library", "/ar/library", "/habits/overtrading". The English start page keeps the texts of index.html. */
export async function headsOf(src: string): Promise<Record<string, Head>> {
  const heads: Record<string, Head> = {};
  for (const lang of LANGS) {
    const { phrases = {}, shared = {} } = lang === "en" ? {} : await import(pathToFileURL(join(src, "lib/words", `${lang}.ts`)).href);
    const words = await wordsIn(src, lang, phrases), { say } = words, dir = lang === "ar" ? "rtl" : "ltr";
    const picture = `/share/opponent-${lang}.jpg`, drawn = lang !== "en" && existsSync(join(src, "../public", picture)) && { picture, says: say(PICTURE) };
    for (const page of OPEN_PAGES) {
      const [name, ...about] = TOLD[page], head: Head = { lang, dir, page };
      if (lang !== "en" || page) {
        // The titles the browser shows: useFront, and lib/page-title.ts with the names of the menu.
        const called = shared.nav?.[page] ?? say(name);
        Object.assign(head, { title: FRONT.includes(page) ? `${SITE}: ${called}` : `${called} · ${SITE}`, about: together(about.map(say)) }, !page && { share: `${SITE}: ${say(SLOGAN)}` }, drawn);
      }
      if (page === "habits") { const { title, about } = headOfAll(words.tx, lang, say); Object.assign(head, { title: `${title} · ${SITE}`, about, text: habitsText(words) }); }
      heads[pathIn(lang, `/${page}`)] = head;
    }
    for (const habit of HABITS) {
      const page = `habits/${habit.at}`, { title, about } = headOf(habit, words.tx.topics[habit.id], lang, say);
      heads[pathIn(lang, `/${page}`)] = { lang, dir, page, title: `${title} · ${SITE}`, about, ...drawn, text: habitText(words, habit) };
    }
  }
  return heads;
}

export const sitemap = (addresses: string[]): string => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${addresses.map(at => `  <url><loc>https://traderboard.io${at}</loc></url>`).join("\n")}
</urlset>
`;

export function heads(src: string): Plugin {
  return {
    name: "heads", apply: "build",
    async generateBundle() {
      const all = await headsOf(src);
      this.emitFile({ type: "asset", fileName: "heads.json", source: JSON.stringify(all) });
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap(Object.keys(all)) });
    },
  };
}
