/** What the habit pages say (pages/Research.tsx for members, pages/Habits.tsx for everyone). The other languages are in research/, French and Portuguese among their sentences (inWords in say.ts). */

export type TopicId =
  | "held_losers" | "bigger_after_loss" | "quick_after_loss" | "busy_days" | "late_night"
  | "feelings" | "leverage" | "chasing" | "rules" | "learning"
  | "overconfidence" | "thrill" | "crowd" | "one_place" | "checking" | "ostrich" | "echo" | "last_results" | "stop_loss" | "easy_apps" | "tired" | "pumps" | "sunk_cost" | "round_numbers";

interface Topic { name: string; what: string; found: string; how: string }

const en = {
  question: "Why does TraderBoard look at these habits? Each one is backed by published studies. Here is what they found, and how TraderBoard checks it in your own trades.",
  facts: [
    "A loss hurts about twice as much as an equal gain pleases.",
    "Fewer than 1 in 100 day traders earned steady profits.",
    "About 97 in 100 people who day-traded futures for 300+ days lost money.",
  ],
  factSources: ["Kahneman & Tversky 1979", "Barber et al. 2014", "Chague et al. 2019"],
  cryptoTitle: "Does this hold in crypto?",
  cryptoText: "Mostly yes, and often more strongly. Crypto traders also hold losing coins too long, copy each other, and follow attention. Three things make crypto harder:",
  cryptoDiff: ["The market never closes, so late-night trading is common.", "Leverage is high, so losses come bigger and faster.", "Many small coins behave like lottery tickets."],
  foundTitle: "What studies found",
  howTitle: "In your trades",
  notYet: "Not measured yet",
  open: "Open {page}",
  markets: { S: "Stocks", F: "Futures", C: "Crypto", L: "Experiment", R: "Review", T: "Theory" },
  legend: "Each study shows the market it looked at. Click a study to open it.",
  limitsTitle: "What this research can and cannot tell you",
  limits: [
    "TraderBoard compares you with your own history, not with a fixed rule. A habit is only shown when your trades show it clearly.",
    "A pattern is a warning, not proof. With few trades, the result can be chance, and the page says so.",
    "TraderBoard gives no buy or sell signals. It shows how you trade, so you can decide what to change.",
    "Most papers are published by journals that charge to read them. Free author copies are often on SSRN or arXiv.",
  ],
  topics: {
    held_losers: {
      name: "Holding losers, selling winners",
      what: "Closing winning trades quickly, but keeping losing ones open hoping they come back.",
      found: "Investors sold winners about 1.5 times as readily as losers, and the losers they kept did worse. Professional traders do it too, and it was found in Bitcoin.",
      how: "Compares how long you hold losing trades with winning ones, and warns you on open positions that are losing.",
    },
    bigger_after_loss: {
      name: "Bigger trades after a loss",
      what: "Raising your size to win back a loss quickly.",
      found: "After losing in the morning, futures traders took more risk in the afternoon. Losses still open push people to take more risk than losses already closed.",
      how: "Compares your trade size after a loss with your usual size, and tracks it month by month.",
    },
    quick_after_loss: {
      name: "Trading again right after a loss",
      what: "Jumping into the next trade minutes after a loss, often called revenge trading.",
      found: "Losses change the next decision, and traders who react strongly to them do worse. There is little research on how fast traders come back, so TraderBoard shows this but does not score it.",
      how: "Measures the time between a losing trade and your next one. You can test a waiting rule on your past trades.",
    },
    busy_days: {
      name: "Trading too much",
      what: "Days with many more trades than usual, often driven by excitement or boredom.",
      found: "The households that traded most earned about 11% a year against 17.9% for the market. Costs ate the difference.",
      how: "Marks unusually busy days and shows how much of your profit went to fees.",
    },
    late_night: {
      name: "Late nights and lost sleep",
      what: "Trading between midnight and 6 am, or after a short night.",
      found: "After lost sleep, people made riskier choices and paid less attention to losses. Whole markets did worse after the clocks changed.",
      how: "Marks trades opened late at night and lets you note your sleep in the daily check-in.",
    },
    feelings: {
      name: "Naming your feelings",
      what: "Noticing whether you trade calm, angry, scared or excited.",
      found: "People who felt strongly but could name their feelings made better decisions. Better traders noticed their emotions and managed them.",
      how: "The daily check-in asks how you feel, and Behavior compares your results by mood.",
    },
    leverage: {
      name: "High leverage",
      what: "Borrowing to make positions many times bigger than your money.",
      found: "When leverage for retail traders was limited, they lost less, mainly because they traded less.",
      how: "Shows your result at each leverage level, so you can see where you lose most.",
    },
    chasing: {
      name: "Chasing jumps and lottery coins",
      what: "Buying a coin right after it jumped, or putting money in small coins hoping for a huge win.",
      found: "People buy what grabs their attention, and those buys then do badly. Crypto traders copy each other, more when the market is uncertain.",
      how: "Marks buys made after the coin already rose 10% in a day, and buys of coins that jumped 20% in one day, and shows what they cost you.",
    },
    rules: {
      name: "Rules set in advance",
      what: "Deciding before you trade what you will do, such as \"if I lose, I wait 30 minutes\".",
      found: "\"If X happens, I will do Y\" plans make people much more likely to act as they meant to. Tracking progress helps people reach goals.",
      how: "The Rule Test shows what a rule would have changed in your past trades, in money.",
    },
    learning: {
      name: "Getting better takes time",
      what: "Whether your habits improve as you gain experience.",
      found: "Experience made traders better at selling losers, but slowly. Many learned mainly by giving up and leaving.",
      how: "Shows your results and habits month by month, so you can see progress in money.",
    },
    overconfidence: {
      name: "Feeling too sure after wins",
      what: "A few good trades make you feel you can't go wrong, so you trade more and take more risk.",
      found: "Traders give themselves too much credit for wins and then trade too aggressively. Professional traders who most believed they controlled chance events did worse and earned less.",
      how: "Shows your average result on the next trade after two or more wins in a row.",
    },
    thrill: {
      name: "Trading for the thrill",
      what: "Opening trades because it is exciting, not because your plan says so.",
      found: "People who enjoy gambling traded about 1.5 times as much. Reviews of crypto trading describe the same warning signs as gambling, such as fear of missing out.",
      how: "Unusually busy days are the closest sign in your trades. The daily check-in lets you note how you felt.",
    },
    crowd: {
      name: "Copying other traders",
      what: "Taking a trade because someone else is winning with it.",
      found: "Seeing other people's results made people take more risk, and a copy button made it stronger. People also talk about their wins more than their losses.",
      how: "Your trades don't show who gave you the idea. A tag such as \"copied\" lets you compare those trades with your own ideas.",
    },
    one_place: {
      name: "Too much in one coin",
      what: "Putting most of your money or trades into one or two coins.",
      found: "Most individual investors held too few different stocks, and it cost most of them money. Those who put the most in one place also traded more and did worse.",
      how: "Shows how many trades and how much money each coin made or lost.",
    },
    checking: {
      name: "Checking too often",
      what: "Looking at prices and open trades again and again.",
      found: "In a test with professional traders, those who saw prices less often made 53% more profit. Seeing every small loss makes risk harder to bear.",
      how: "Your trades don't show how often you look, so TraderBoard can't measure this.",
    },
    ostrich: {
      name: "Looking away from losses",
      what: "Not opening your account when you know the news is bad.",
      found: "Investors logged in 9.5% less after the market fell, and checked more when it rose.",
      how: "Your trades don't show when you looked away. Phone alerts and the weekly Review can bring the bad days to you.",
    },
    echo: {
      name: "Hearing only what you want to hear",
      what: "Following people who agree with you, and skipping reasons you may be wrong.",
      found: "On a trading network, optimists were 5 times more likely to follow other optimists. Beliefs formed that way went with lower returns and more trading.",
      how: "Your trades don't show what you read. Before a trade, try writing one reason it could fail in your notes.",
    },
    last_results: {
      name: "Believing the last results will go on",
      what: "Expecting a rise to continue because it just happened, or expecting a run of losses to turn.",
      found: "Investors expected the most after prices had already gone up. People also see patterns in results that are only chance.",
      how: "Shows your average result on the next trade after a run of wins or losses, so you can see what really follows.",
    },
    stop_loss: {
      name: "Stop-losses",
      what: "Setting the exit for a losing trade before you open it.",
      found: "In an experiment, people who could set automatic stop-losses held their losers less. Whether a stop also improves profit depends on how prices move.",
      how: "Compares how long you hold losing trades with winning ones. Most exchange files don't say whether a stop was set.",
    },
    easy_apps: {
      name: "When trading is too easy",
      what: "Trading more because the phone is always in your hand.",
      found: "Investors who moved to online trading went from beating the market by over 2% a year to trailing it by over 3%, and traded more.",
      how: "Marks unusually busy days and shows how much of your profit went to fees.",
    },
    tired: {
      name: "Tired and stressed decisions",
      what: "Making many decisions in a row, or trading under stress.",
      found: "The more forecasts analysts made in one day, the less accurate they became. Raising a stress hormone for 8 days changed how much risk people took.",
      how: "Shows your average result by hour and weekday, so you can see when your trades get worse.",
    },
    pumps: {
      name: "Pump-and-dump groups",
      what: "Buying a small coin because a group says it is about to jump.",
      found: "Prices jump for a short time and quickly fall back. They often rise before the signal, which points to money moving from late buyers to insiders.",
      how: "Marks buys of coins that jumped 20% or more in one day during the 30 days before you bought.",
    },
    sunk_cost: {
      name: "Holding on because of what it cost you",
      what: "Staying in a trade, or adding to it, because you have already lost so much on it.",
      found: "People find it hard to let go of what already cost them. In a lab, 15 minutes of mindfulness made it easier.",
      how: "Warns you on open positions that are losing. Adding to a losing trade is not measured yet.",
    },
    round_numbers: {
      name: "Round prices",
      what: "Buying or selling because the price is near a round number, such as $100,000.",
      found: "Stock traders buy just below round prices and sell just above them, and it costs them close to $1 billion a year. Bitcoin prices also gather at round numbers.",
      how: "TraderBoard does not check this yet.",
    },
  } as Record<TopicId, Topic>,
};
export type ResearchText = typeof en;
export default en;
