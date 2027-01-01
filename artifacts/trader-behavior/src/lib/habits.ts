import type { ResearchText, TopicId } from "./research-en.ts";

/**
 * The habits, for the members' page (pages/Research.tsx), the open pages (pages/Habits.tsx) and what these say before their scripts run
 * (scripts/heads.ts). What each habit is and what studies found is in research-en.ts and research/. The sentences here are English and said
 * with say() where they are shown. Full list of studies: docs/RESEARCH_LIBRARY.md.
 */
export type { TopicId };
export type Market = "S" | "F" | "C" | "L" | "R" | "T";
/** `found` is the library's own line about it, word for word, because lib/found has that line in every language. */
export interface Study { cite: string; title: string; market: Market; url: string; found?: string }
/** What helped people in a study. Left out where that study is among the habit's own. */
interface Helped { line: string; cite: string }
export interface Habit {
  id: TopicId;
  /** Its address, /habits/<at>: the same in every language, and never changed once it is online. */
  at: string;
  /** What others call it, and what people type into a search. */
  also?: string;
  /** One thing to try. About the habit, never about what to buy or sell. */
  tip: string;
  helped?: Helped;
  /** The same subject in the library. */
  shelf: string;
  /** Where TraderBoard shows it. Without one it is not measured yet. */
  pages: { href: string; nav: string }[];
  studies: Study[];
}

const PLAN: Helped = { line: "A plan like “if this happens, I will do that” makes people much more likely to do what they meant to.", cite: "Gollwitzer 1999" };
const NAMED: Helped = { line: "People who could name what they felt made better decisions.", cite: "Seo & Barrett 2007" };
const LESS: Helped = { line: "In a test, professional traders who saw prices less often made 53% more profit.", cite: "Larson, List & Metcalfe 2016" };
const STOP: Helped = { line: "What helped in a controlled experiment: setting an automatic stop-loss when entering the trade. Reminders alone did not help.", cite: "Fischbacher, Hoffmann & Schudy 2017" };
const TRACK: Helped = { line: "Tracking progress helps people reach goals, more so when it's written down or shared.", cite: "Harkin et al. 2016" };

/** Studies that say something about more than one habit. */
const HOUSE: Study = { cite: "Thaler & Johnson 1990", title: "Gambling with the house money and trying to break even", market: "L", url: "https://doi.org/10.1287/mnsc.36.6.643", found: "After a loss, people take bets that offer a chance to get back to even. After a gain, they gamble more freely with \"house money\"." };
const AFTERNOON: Study = { cite: "Coval & Shumway 2005", title: "Do behavioral biases affect prices?", market: "F", url: "https://doi.org/10.1111/j.1540-6261.2005.00723.x", found: "Futures traders who lost in the morning took more risk in the afternoon." };
const REALIZED: Study = { cite: "Imas 2016", title: "The realization effect: Risk-taking after realized versus paper losses", market: "L", url: "https://doi.org/10.2139/ssrn.2403865", found: "After a closed loss, people take less risk. After a loss that's still open, they take more." };

export const HABITS: Habit[] = [
  {
    id: "held_losers", at: "holding-losing-trades", also: "disposition effect", shelf: "disposition",
    tip: "Choose your exit before you open a trade, and close it there.", helped: STOP,
    pages: [{ href: "/behavior", nav: "nav.behavior" }, { href: "/positions", nav: "nav.positions" }],
    studies: [
      { cite: "Odean 1998", title: "Are investors reluctant to realize their losses?", market: "S", url: "https://doi.org/10.2139/ssrn.94142", found: "Investors at a US broker sold winners about 1.5 times as readily as losers. The winners they sold then did better than the losers they kept." },
      { cite: "Locke & Mann 2005", title: "Professional trader discipline and trade disposition", market: "F", url: "https://doi.org/10.1016/j.jfineco.2004.01.004", found: "Futures floor traders held losing positions longer. Those who did were less successful." },
      { cite: "Weber & Camerer 1998", title: "The disposition effect in securities trading: an experimental analysis", market: "L", url: "https://doi.org/10.1016/s0167-2681(97)00089-9", found: "The effect shows up in a lab too. It shrinks when positions are closed for the trader automatically." },
      { cite: "Schatzmann & Haslhofer 2023", title: "Exploring investor behavior in Bitcoin: a study of the disposition effect", market: "C", url: "https://arxiv.org/abs/2010.12415", found: "Bitcoin investors showed the effect, but not in every period: its strength changed with the market." },
    ],
  },
  {
    id: "bigger_after_loss", at: "bigger-trades-after-a-loss", also: "chasing losses", shelf: "after_loss",
    tip: "After a loss, stay with your usual size.", helped: PLAN,
    pages: [{ href: "/behavior", nav: "nav.behavior" }, { href: "/trends", nav: "nav.trends" }],
    studies: [HOUSE, AFTERNOON, REALIZED],
  },
  {
    id: "quick_after_loss", at: "revenge-trading", also: "revenge trading", shelf: "after_loss",
    tip: "After a loss, take a 30-minute break before your next trade.", helped: PLAN,
    pages: [{ href: "/behavior", nav: "nav.behavior" }, { href: "/backtest", nav: "nav.backtest" }],
    studies: [
      { cite: "Lo, Repin & Steenbarger 2005", title: "Fear and greed in financial markets: A clinical study of day-traders", market: "S", url: "https://doi.org/10.3386/w11243", found: "Traders who reacted more strongly to gains and losses did worse." },
      AFTERNOON, HOUSE,
    ],
  },
  {
    id: "busy_days", at: "overtrading", also: "overtrading", shelf: "overtrading",
    tip: "Decide how many trades you want before the day starts.", helped: PLAN,
    pages: [{ href: "/behavior?look=habits", nav: "nav.behavior" }, { href: "/income", nav: "nav.pnl" }],
    studies: [
      // Without the library's line: the sentence above the list says the same.
      { cite: "Barber & Odean 2000", title: "Trading is hazardous to your wealth", market: "S", url: "https://doi.org/10.2139/ssrn.219228" },
      { cite: "Barber, Lee, Liu & Odean 2009", title: "Just how much do individual investors lose by trading?", market: "S", url: "https://doi.org/10.1093/rfs/hhn046", found: "Individual investors in Taiwan lost about 3.8% a year in total by trading, much of it to costs." },
      { cite: "Barber, Lee, Liu & Odean 2014", title: "The cross-section of speculator skill: Evidence from day trading", market: "S", url: "https://doi.org/10.1016/j.finmar.2013.05.006", found: "Fewer than 1% of day traders earned steady profits." },
      { cite: "Chague, De-Losso & Giovannetti 2019", title: "Day trading for a living?", market: "F", url: "https://doi.org/10.2139/ssrn.3423101", found: "Of people who day-traded Brazil's index futures for 300+ days, about 97% lost money." },
    ],
  },
  {
    id: "late_night", at: "trading-late-at-night", also: "night trading", shelf: "sleep",
    tip: "Leave trades between midnight and 6 am for the morning.", helped: PLAN,
    pages: [{ href: "/behavior?look=habits", nav: "nav.behavior" }],
    studies: [
      { cite: "Killgore, Balkin & Wesensten 2006", title: "Impaired decision making following 49 h of sleep deprivation", market: "L", url: "https://doi.org/10.1111/j.1365-2869.2006.00487.x", found: "Lack of sleep led to riskier choices." },
      { cite: "Venkatraman et al. 2011", title: "Sleep deprivation biases the neural mechanisms underlying economic preferences", market: "L", url: "https://doi.org/10.1523/jneurosci.4407-10.2011", found: "After lost sleep, people focused more on gains and less on losses." },
      { cite: "Kamstra, Kramer & Levi 2000", title: "Losing sleep at the market: The daylight saving anomaly", market: "S", url: "https://doi.org/10.2139/ssrn.208623", found: "Whole markets did worse after the clocks changed and people lost an hour of sleep." },
    ],
  },
  {
    id: "feelings", at: "naming-your-feelings", also: "managing emotions in trading", shelf: "emotion_regulation",
    tip: "One honest word a day is enough: calm, tired, in a hurry.",
    pages: [{ href: "/behavior?look=mood", nav: "nav.behavior" }],
    studies: [
      { cite: "Seo & Barrett 2007", title: "Being emotional during decision making—good or bad?", market: "L", url: "https://doi.org/10.5465/amj.2007.26279217", found: "People who felt strongly but could name their feelings decided better." },
      { cite: "Fenton-O'Creevy et al. 2011", title: "Thinking, feeling and deciding: The influence of emotions on the decision making and performance of traders", market: "F", url: "https://doi.org/10.1002/job.720", found: "Better traders noticed their emotions and managed them, rather than avoiding them." },
      { cite: "Kuhnen & Knutson 2011", title: "The influence of affect on beliefs, preferences, and financial decisions", market: "L", url: "https://doi.org/10.1017/s0022109011000123", found: "Excitement made people take more risk and feel surer of themselves. Anxiety did the opposite." },
    ],
  },
  {
    id: "leverage", at: "high-leverage", also: "overleveraging", shelf: "leverage",
    tip: "Choose a size that lets you sleep well. You can always grow later.",
    pages: [{ href: "/risk", nav: "nav.risk" }, { href: "/behavior", nav: "nav.behavior" }],
    studies: [
      { cite: "Heimer & Simsek 2019", title: "Should retail investors' leverage be limited?", market: "F", url: "https://doi.org/10.3386/w24176", found: "After US limits on forex leverage, retail traders lost less, mainly because they traded less." },
    ],
  },
  {
    id: "chasing", at: "chasing-price-jumps", also: "FOMO, the fear of missing out", shelf: "attention",
    tip: "When a coin has just jumped, give it a day before you buy.", helped: PLAN,
    pages: [{ href: "/behavior?look=habits", nav: "nav.behavior" }, { href: "/income", nav: "nav.pnl" }],
    studies: [
      { cite: "Barber & Odean 2008", title: "All that glitters: The effect of attention and news on the buying behavior of individual and institutional investors", market: "S", url: "https://doi.org/10.2139/ssrn.460660", found: "Individual investors buy what grabs their attention: news, big moves, high volume." },
      { cite: "Kumar 2009", title: "Who gambles in the stock market?", market: "S", url: "https://doi.org/10.1111/j.1540-6261.2009.01483.x", found: "Some investors prefer cheap, lottery-like stocks and lose on them." },
      { cite: "Bouri, Gupta & Roubaud 2019", title: "Herding behaviour in cryptocurrencies", market: "C", url: "https://doi.org/10.1016/j.frl.2018.07.008", found: "Crypto traders herd, and more so when uncertainty is high." },
      { cite: "Liu & Tsyvinski 2021", title: "Risks and returns of cryptocurrency", market: "C", url: "https://doi.org/10.3386/w24877", found: "Crypto returns follow momentum and investor attention more than usual market factors." },
    ],
  },
  {
    id: "rules", at: "trading-rules", also: "trading plan", shelf: "implementation_intentions",
    tip: "Keep it short: two or three rules you really follow.",
    pages: [{ href: "/backtest", nav: "nav.backtest" }],
    studies: [
      { cite: "Gollwitzer 1999", title: "Implementation intentions: Strong effects of simple plans", market: "L", url: "https://doi.org/10.1037/0003-066x.54.7.493", found: "\"If X happens, I will do Y\" plans make people much more likely to act as they meant to." },
      { cite: "Harkin et al. 2016", title: "Does monitoring goal progress promote goal attainment? A meta-analysis of the experimental evidence", market: "R", url: "https://doi.org/10.1037/bul0000025", found: "Tracking progress helps people reach goals, more so when it's written down or shared." },
    ],
  },
  {
    id: "learning", at: "getting-better", also: "learning curve", shelf: "learning",
    tip: "Keep doing what worked, and write a short note on your trading days.", helped: TRACK,
    pages: [{ href: "/trends", nav: "nav.trends" }],
    studies: [
      { cite: "Nicolosi, Peng & Zhu 2009", title: "Do individual investors learn from their trading experience?", market: "S", url: "https://doi.org/10.1016/j.finmar.2008.07.001", found: "Investors adjusted to what they experienced and slowly improved." },
      { cite: "Feng & Seasholes 2005", title: "Do investor sophistication and trading experience eliminate behavioral biases in financial markets?", market: "S", url: "https://doi.org/10.2139/ssrn.694769", found: "Experience reduced the reluctance to sell at a loss, but didn't remove it." },
      { cite: "Seru, Shumway & Stoffman 2010", title: "Learning by trading", market: "S", url: "https://doi.org/10.1093/rfs/hhp060", found: "Investors became better at avoiding the disposition effect, but many learned mainly by giving up and leaving." },
    ],
  },
  {
    id: "overconfidence", at: "overconfidence", also: "overconfidence", shelf: "overconfidence",
    tip: "After a few good trades, stay with your usual size.", helped: PLAN,
    pages: [{ href: "/behavior", nav: "nav.behavior" }],
    studies: [
      { cite: "Gervais & Odean 2001", title: "Learning to be overconfident", market: "T", url: "https://doi.org/10.2139/ssrn.36313", found: "Traders take too much credit for their wins, become too sure of themselves, and then trade too aggressively." },
      { cite: "Statman, Thorley & Vorkink 2006", title: "Investor overconfidence and trading volume", market: "S", url: "https://doi.org/10.2139/ssrn.168472", found: "People trade more after the market has gone up, which fits growing confidence." },
      { cite: "Fenton-O'Creevy, Nicholson, Soane & Willman 2003", title: "Trading on illusions: Unrealistic perceptions of control and trading performance", market: "F", url: "https://doi.org/10.1348/096317903321208880", found: "Of 107 professional traders, those who most believed they controlled chance events performed worse and earned less." },
    ],
  },
  {
    id: "thrill", at: "trading-for-the-thrill", also: "sensation seeking", shelf: "sensation_seeking",
    tip: "Before a trade, ask yourself: is this my plan, or am I looking for excitement?", helped: NAMED,
    pages: [{ href: "/behavior?look=habits", nav: "nav.behavior" }],
    studies: [
      { cite: "Grinblatt & Keloharju 2009", title: "Sensation seeking, overconfidence, and trading activity", market: "S", url: "https://doi.org/10.3386/w12223", found: "Investors who seek thrills, and those who are too sure of themselves, trade more often." },
      { cite: "Dorn & Sengmueller 2009", title: "Trading as entertainment?", market: "S", url: "https://doi.org/10.2139/ssrn.891438", found: "Clients who enjoy gambling or dealing with money traded about 1.5 times as much as those who do not." },
      { cite: "Delfabbro, King & Williams 2021", title: "The psychology of cryptocurrency trading: Risk and protective factors", market: "C", url: "https://doi.org/10.1556/2006.2021.00037", found: "A review that links crypto trading risks to gambling: fear of missing out, constant thinking about it, and regret." },
      { cite: "Andrade, Odean & Lin 2016", title: "Bubbling with excitement: An experiment", market: "L", url: "https://doi.org/10.2139/ssrn.2024549", found: "People who watched an exciting video before trading pushed prices into bigger bubbles." },
    ],
  },
  {
    id: "crowd", at: "copying-other-traders", also: "copy trading", shelf: "social_trading",
    tip: "Before you copy a trade, write down your own reason for it.",
    pages: [{ href: "/strategies", nav: "nav.strategies" }],
    studies: [
      { cite: "Apesteguia, Oechssler & Weidenholzer 2020", title: "Copy trading", market: "L", url: "https://doi.org/10.1287/mnsc.2019.3508", found: "Seeing how well others did made people take more risk. Being able to copy them made it even stronger." },
      { cite: "Han, Hirshleifer & Walden 2022", title: "Social transmission bias and investor behavior", market: "T", url: "https://doi.org/10.3386/w24281", found: "People talk about their wins more than their losses, so risky trading looks better than it is and spreads." },
      { cite: "Bikhchandani, Hirshleifer & Welch 1992", title: "A theory of fads, fashion, custom, and cultural change as informational cascades", market: "T", url: "https://doi.org/10.1086/261849", found: "People copy others and ignore what they know themselves." },
    ],
  },
  {
    id: "one_place", at: "too-much-in-one-coin", also: "concentration risk", shelf: "diversification",
    tip: "Decide beforehand how much of your money one coin may hold.",
    pages: [{ href: "/strategies", nav: "nav.strategies" }],
    studies: [
      { cite: "Goetzmann & Kumar 2008", title: "Equity portfolio diversification", market: "S", url: "https://doi.org/10.3386/w8686", found: "Most individual investors held too few different stocks, and it cost most of them money." },
      { cite: "Anderson 2013", title: "Trading and under-diversification", market: "S", url: "https://doi.org/10.2139/ssrn.871435", found: "Investors who put most of their money in a few stocks traded more and did worse." },
    ],
  },
  {
    id: "checking", at: "checking-prices-too-often", also: "myopic loss aversion", shelf: "myopic",
    tip: "Choose fixed times to look at your trades, and leave the phone alone in between.",
    pages: [],
    studies: [
      { cite: "Benartzi & Thaler 1995", title: "Myopic loss aversion and the equity premium puzzle", market: "T", url: "https://doi.org/10.3386/w4369", found: "People who feel losses more than gains, and look at their money often, find risk harder to bear than people who look rarely." },
      { cite: "Larson, List & Metcalfe 2016", title: "Can myopic loss aversion explain the equity premium puzzle? Evidence from a natural field experiment with professional traders", market: "F", url: "https://doi.org/10.3386/w22605", found: "Professional traders who saw prices less often invested 33% more in risky assets and made 53% more profit." },
    ],
  },
  {
    id: "ostrich", at: "looking-away-from-losses", also: "ostrich effect", shelf: "ostrich",
    tip: "Choose one day a week to look at everything, the good and the bad.", helped: TRACK,
    pages: [{ href: "/review", nav: "nav.review" }],
    studies: [
      { cite: "Karlsson, Loewenstein & Seppi 2009", title: "The ostrich effect: Selective attention to information", market: "S", url: "https://doi.org/10.2139/ssrn.772125", found: "Investors check their accounts more when markets rise, and look away when they fall." },
      { cite: "Sicherman, Loewenstein, Seppi & Utkus 2016", title: "Financial attention", market: "S", url: "https://doi.org/10.2139/ssrn.2339287", found: "Account logins fell by 9.5% after the market went down." },
    ],
  },
  {
    id: "echo", at: "confirmation-bias", also: "confirmation bias", shelf: "confirmation",
    tip: "Read one good opinion that disagrees with yours before you decide.",
    pages: [],
    studies: [
      { cite: "Nickerson 1998", title: "Confirmation bias: A ubiquitous phenomenon in many guises", market: "R", url: "https://doi.org/10.1037/1089-2680.2.2.175", found: "A review: people look for, and read, evidence in ways that support what they already believe." },
      { cite: "Cookson, Engelberg & Mullins 2023", title: "Echo chambers", market: "S", url: "https://doi.org/10.31235/osf.io/n2q9h", found: "Among 400,000 users of a trading network, optimists were 5 times more likely to follow other optimists. Beliefs formed this way went with lower returns." },
    ],
  },
  {
    id: "last_results", at: "recency-bias", also: "recency bias", shelf: "extrapolation",
    tip: "Look at your plan before the next trade, not at the last result.", helped: PLAN,
    pages: [{ href: "/behavior", nav: "nav.behavior" }],
    studies: [
      { cite: "Greenwood & Shleifer 2014", title: "Expectations of returns and expected returns", market: "S", url: "https://doi.org/10.3386/w18686", found: "Investors expect the best returns after prices have already gone up, which is when models expect less." },
      { cite: "Rabin & Vayanos 2010", title: "The gambler's and hot-hand fallacies: Theory and applications", market: "T", url: "https://doi.org/10.2139/ssrn.954636", found: "People see patterns in random results: they expect a short run to turn, and a long run to continue." },
      { cite: "Malmendier & Nagel 2011", title: "Depression babies: Do macroeconomic experiences affect risk taking?", market: "S", url: "https://doi.org/10.3386/w14813", found: "What people lived through changes how much risk they take, and recent results count most." },
    ],
  },
  {
    id: "stop_loss", at: "stop-losses", shelf: "stop_loss",
    tip: "Write down where you leave, for a loss and for a gain, while you’re still calm.",
    pages: [{ href: "/behavior", nav: "nav.behavior" }],
    studies: [
      { cite: "Fischbacher, Hoffmann & Schudy 2017", title: "The causal effect of stop-loss and take-gain orders on the disposition effect", market: "L", url: "https://doi.org/10.1093/rfs/hhx016", found: "People who could set automatic stop-losses held their losers less, because they closed more of them." },
      { cite: "Kaminski & Lo 2014", title: "When do stop-loss rules stop losses?", market: "S", url: "https://doi.org/10.2139/ssrn.968338", found: "Whether a stop-loss rule helps depends on how prices behave. Some rules added to returns in US stocks from 1950 to 2004." },
    ],
  },
  {
    id: "easy_apps", at: "easy-trading-apps", also: "impulsive trading", shelf: "trading_apps",
    tip: "Turn off the price alerts you don’t need, and move the app off your first screen.", helped: LESS,
    pages: [{ href: "/review", nav: "nav.review" }],
    studies: [
      { cite: "Barber & Odean 2002", title: "Online investors: Do the slow die first?", market: "S", url: "https://doi.org/10.2139/ssrn.219242", found: "Investors who moved online traded more and did worse: from beating the market by over 2% a year to trailing it by over 3%." },
      { cite: "Barber, Huang, Odean & Schwarz 2022", title: "Attention induced trading and returns: Evidence from Robinhood users", market: "S", url: "https://doi.org/10.2139/ssrn.3715077", found: "App users piled into the same top-movers, and those stocks then did badly." },
    ],
  },
  {
    id: "tired", at: "decision-fatigue", also: "decision fatigue", shelf: "fatigue",
    tip: "The market will be there tomorrow. Come back with a clear head.",
    pages: [{ href: "/behavior", nav: "nav.behavior" }],
    studies: [
      { cite: "Kandasamy et al. 2014", title: "Cortisol shifts financial risk preferences", market: "L", url: "https://doi.org/10.1073/pnas.1317908111", found: "Raising a stress hormone for 8 days made people avoid risk more." },
      { cite: "Hirshleifer, Levi, Lourie & Teoh 2019", title: "Decision fatigue and heuristic analyst forecasts", market: "S", url: "https://doi.org/10.3386/w24293", found: "The more forecasts analysts made in a day, the less accurate they became and the more shortcuts they took." },
    ],
  },
  {
    id: "pumps", at: "pump-and-dump-groups", shelf: "pump_dump",
    tip: "Before you follow a group, ask who bought before you.",
    pages: [{ href: "/behavior", nav: "nav.behavior" }],
    studies: [
      { cite: "Li, Shin & Wang 2018", title: "Cryptocurrency pump-and-dump schemes", market: "C", url: "https://doi.org/10.2139/ssrn.3267041", found: "Prices jump for a short time and quickly fall back. Prices often rise before the signal, which points to money moving from outsiders to insiders." },
      { cite: "Da, Engelberg & Gao 2011", title: "In search of attention", market: "S", url: "https://doi.org/10.2139/ssrn.1364209", found: "Google searches measure retail attention, and attention-driven buying pushes prices up, then back." },
    ],
  },
  {
    id: "sunk_cost", at: "sunk-cost", also: "sunk cost fallacy", shelf: "sunk_cost",
    tip: "Ask yourself: if I had no trade here, would I open this one today?",
    pages: [{ href: "/positions", nav: "nav.positions" }],
    studies: [
      { cite: "Hafenbrack, Kinias & Barsade 2014", title: "Debiasing the mind through meditation: Mindfulness and the sunk-cost bias", market: "L", url: "https://doi.org/10.5465/ambpp.2013.11582abstract", found: "After 15 minutes of mindfulness, people were better at letting go of something that had already cost them." },
      REALIZED,
    ],
  },
  {
    id: "round_numbers", at: "round-prices", also: "psychological levels", shelf: "round_numbers",
    tip: "Ask yourself why this price, and not the one beside it.",
    pages: [],
    studies: [
      { cite: "Bhattacharya, Holden & Jacobsen 2012", title: "Penny wise, dollar foolish: Buy-sell imbalances on and around round numbers", market: "S", url: "https://doi.org/10.1287/mnsc.1110.1364", found: "Traders buy just below round prices and sell just above them. This costs them close to $1 billion a year." },
      { cite: "Urquhart 2017", title: "Price clustering in Bitcoin", market: "C", url: "https://doi.org/10.2139/ssrn.3001719", found: "More than 10% of Bitcoin prices ended in 00, far more than other endings." },
    ],
  },
];
export const HABIT = Object.fromEntries(HABITS.map(h => [h.id, h])) as Record<TopicId, Habit>;
/** By its address, or by the name that the review and the library have for it: they tell lottery coins apart from other jumps. */
export const habitAt = (name: string | null | undefined): Habit | undefined => (name === "lottery" ? HABIT.chasing : HABITS.find(h => h.at === name?.toLowerCase() || h.id === name));

export const GROUPS: { name: string; ids: TopicId[] }[] = [
  { name: "What helps", ids: ["rules", "feelings", "stop_loss", "learning"] },
  { name: "After a loss", ids: ["held_losers", "bigger_after_loss", "quick_after_loss", "sunk_cost"] },
  { name: "Excitement and confidence", ids: ["chasing", "pumps", "thrill", "overconfidence", "last_results"] },
  { name: "Size and risk", ids: ["leverage", "one_place", "round_numbers"] },
  { name: "Time and energy", ids: ["busy_days", "late_night", "tired", "checking", "easy_apps"] },
  { name: "Other people and news", ids: ["crowd", "echo", "ostrich"] },
];

/** What helped people in studies, in a line each. */
export const HELPED: { topic: TopicId; helped: Helped }[] = [{ topic: "rules", helped: PLAN }, { topic: "feelings", helped: NAMED }, { topic: "checking", helped: LESS }];

type Say = (text: string) => string;
/** The habit's other names: in the reader's words, and in English, as many traders say it, unless the word is the same. */
export function otherNames({ also }: Habit, say: Say): string[] {
  if (!also) return [];
  const own = say(also);
  return own.toLowerCase().includes(also.split(",")[0].toLowerCase()) ? [own] : [own, also];
}
const COLON: Record<string, string> = { fr: "\u00a0: ", zh: "：" }, inRow = (lang: string, ...parts: string[]) => parts.join(lang === "zh" ? "" : " ");
/** What a habit's page is called in the browser and in a search, where people look for the other name first. And the lines under it. */
export function headOf(habit: Habit, { name, what, found }: ResearchText["topics"][TopicId], lang: string, say: Say): { title: string; about: string } {
  const [other] = otherNames(habit, say);
  return { title: other ? other[0].toLocaleUpperCase(lang) + other.slice(1) + (COLON[lang] ?? ": ") + name : name, about: inRow(lang, what, found) };
}
export const ONLY = "Habits only. We never tell you what to buy or sell.";
/** The same for the list of all habits, with its name and the line that it opens with. */
export function headOfAll({ foundTitle }: ResearchText, lang: string, say: Say): { name: string; title: string; lead: string; about: string } {
  const name = say("Trading habits"), lead = say("What published studies found about {n} trading habits, and one thing to try for each.").replace("{n}", String(HABITS.length));
  return { name, title: name + (COLON[lang] ?? ": ") + foundTitle, lead, about: inRow(lang, lead, say(ONLY)) };
}
