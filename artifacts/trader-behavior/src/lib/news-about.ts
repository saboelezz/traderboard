import { say } from "@/lib/say";

/**
 * What a story is about, in TraderBoard's own words. Shown where a source's own text may not be: the outlets' headlines
 * and the few official notices without a summary. The kinds are told from the headline by api-server/src/lib/news-subjects.ts.
 */
const ABOUT: Record<string, () => string> = {
  fed: () => say("About the US central bank, the Fed. What it does with interest rates moves Bitcoin and shares more than almost anything else."),
  ecb: () => say("About Europe's central bank. Its interest rates move the euro, and through it the dollar and Bitcoin."),
  boj: () => say("About Japan's central bank. When rates rise there, money often returns to Japan from shares and coins around the world."),
  rates: () => say("About interest rates, the price of borrowing money. Bitcoin and shares often move when rates change or are expected to."),
  pce: () => say("About US prices, by the measure the Fed watches most. It steers the next interest rate decision."),
  prices: () => say("About inflation, how fast prices rise. It steers the next interest rate decision, and Bitcoin often reacts."),
  jobs: () => say("About jobs. A strong or weak job market steers the next interest rate decision, and Bitcoin often reacts."),
  growth: () => say("About how fast an economy grows. A surprise here can move the dollar, shares and Bitcoin."),
  truce: () => say("About a trade agreement between countries. Calmer trade tends to lift the mood for shares and Bitcoin."),
  trade: () => say("About import taxes and trade between countries. News like this can move shares and Bitcoin quickly."),
  sanctions: () => say("About sanctions, limits on doing business with a country. They can move oil, the dollar and coins."),
  hormuz: () => say("About the Strait of Hormuz, the sea route for much of the world's oil. News from there moves oil prices first, then shares and Bitcoin."),
  energy: () => say("About oil. Its price feeds into inflation, so big moves reach shares and Bitcoin too."),
  budget: () => say("About government money and debt. It can move the dollar and interest rates, and Bitcoin with them."),
  stable: () => say("About stablecoins, coins that hold the value of a dollar. Clear rules for them matter to every exchange and trader."),
  etf: () => say("About funds that let people buy coins on the stock exchange. Money flowing in or out of them can move the price."),
  hack: () => say("About stolen coins. It can move a coin's price, and is a good reminder to keep your keys safe."),
  tokens: () => say("About shares, bonds or money recorded on a blockchain. It shows how banks and regulators take up the technology."),
  crypto: () => say("About cryptocurrencies: their prices, rules or companies. It can move coins directly."),
  yields: () => say("About what US government bonds pay. When they pay more, coins often lose some of their pull; when they pay less, they often gain."),
  gold: () => say("About gold, where many people keep money when they are careful. Bitcoin is often compared with it."),
  dollar: () => say("About the dollar. Coins are priced in it, so a weaker dollar often lifts them and a stronger one weighs on them."),
  markets: () => say("About a move in the big markets for shares and bonds. Bitcoin often moves in the same direction."),
};
export const inOwnWords = (about: string | null, source: string): string => ABOUT[about ?? ""]?.() ?? say("An official notice from {name}. The full text is on its own page.", { name: source });
