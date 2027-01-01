# TraderBoard research library

The studies behind TraderBoard's behaviour analysis, sorted by the behaviour they study.

For each study you'll find:
- what it found, in one line;
- the market it studied:
  - **S**: stocks
  - **F**: futures or derivatives
  - **C**: crypto
  - **L**: lab experiment or brain study
- where it's used in TraderBoard, or where it could be used.

How the analysis itself works is in [BEHAVIOR_METHOD.md](BEHAVIOR_METHOD.md). This file is the reading list behind it.

## About size, downloads and checking

- **Size.** There are many hundreds of papers on trader behaviour; reviews in 2024–2025 screened 170+ for one question alone. Most of them repeat a small core of findings in new countries or new markets. This library keeps that **core**: the studies a finding rests on, plus the crypto studies that test whether it holds there. Section 13 shows how to grow it.
- **Downloads.** The papers aren't stored here. Most are published by journals that own the copyright and charge to read them. Search for a title on Google Scholar to find it. Free author copies are often on SSRN, NBER or arXiv.
- **Checking.** Titles, authors, years and journals are listed as published. Check a citation against the journal before quoting it to customers.
- **Withdrawn studies.** Ariely & Wertenbroch (2002), on deadlines people set for themselves, was taken out on 2027-01-01: its journal withdrew it on 2026-09-02. Crossref names such a withdrawal under `updated-by`. The search in `scripts/research-library/build.mjs` skips titles marked as retracted; the rows here are kept by hand, so look them up now and then.

---

## 1. Foundations: why traders act against their own interest

| Study | Found | Market |
|---|---|---|
| Kahneman & Tversky (1979). "Prospect theory: An analysis of decision under risk." *Econometrica* | A loss hurts about twice as much as an equal gain pleases. People take risks to avoid a sure loss. | L |
| Tversky & Kahneman (1992). "Advances in prospect theory." *Journal of Risk and Uncertainty* | Measured in experiments: losses weigh about 2.25 times as much as gains. | L |
| Thaler (1985). "Mental accounting and consumer choice." *Marketing Science* | People keep money in separate "accounts" in their head. In trading, each position becomes its own account that they don't want to close at a loss. | L |
| Thaler & Shefrin (1981). "An economic theory of self-control." *Journal of Political Economy* | A "planner" self and a "doer" self pull against each other. Rules are how the planner wins. | Theory |
| Barberis & Thaler (2003). "A survey of behavioral finance." *Handbook of the Economics of Finance* | The standard overview of the field. | Review |
| Hirshleifer (2015). "Behavioral finance." *Annual Review of Financial Economics* | A newer overview, covering attention, social influence and feelings. | Review |

---

## 2. Holding losers and selling winners (the disposition effect)

**Used in:** the Behaviour page (measure `loss_holding`), the Review and Dashboard habit "Holding losers too long", and the Positions page warning.

| Study | Found | Market |
|---|---|---|
| Shefrin & Statman (1985). "The disposition to sell winners too early and ride losers too long." *Journal of Finance* | Named the effect, and explained it with prospect theory, mental accounting and regret. | Theory |
| Odean (1998). "Are investors reluctant to realize their losses?" *Journal of Finance* | Investors at a US broker sold winners about 1.5 times as readily as losers. The winners they sold then did better than the losers they kept. | S |
| Weber & Camerer (1998). "The disposition effect in securities trading: An experimental analysis." *Journal of Economic Behavior & Organization* | The effect shows up in a lab too. It shrinks when positions are closed for the trader automatically. | L |
| Grinblatt & Keloharju (2001). "What makes investors trade?" *Journal of Finance* | In all Finnish trades, investors were less likely to sell at a loss. | S |
| Garvey & Murphy (2004). "Are professional traders too slow to realize their losses?" *Financial Analysts Journal* | Professional day traders also held losers longer than winners. | S |
| Locke & Mann (2005). "Professional trader discipline and trade disposition." *Journal of Financial Economics* | Futures floor traders held losing positions longer. Those who did were less successful. | F |
| Frazzini (2006). "The disposition effect and underreaction to news." *Journal of Finance* | The effect is strong enough to slow how prices react to news. | S |
| Barber, Lee, Liu & Odean (2007). "Is the aggregate investor reluctant to realise losses? Evidence from Taiwan." *European Financial Management* | Found across a whole market, Taiwan. | S |
| Kaustia (2010). "Prospect theory and the disposition effect." *Journal of Financial and Quantitative Analysis* | Prospect theory alone doesn't fully explain the effect: reluctance to "make the loss real" matters. | S |
| Ben-David & Hirshleifer (2012). "Are investors really reluctant to realize their losses?" *Review of Financial Studies* | Selling depends on the *size* of the gain or loss, not only on its sign. | S |
| Heimer (2016). "Peer pressure: Social interaction and the disposition effect." *Review of Financial Studies* | Traders on a social trading network showed a stronger effect. | F (forex) |
| Schatzmann & Haslhofer (2023). "Exploring investor behavior in Bitcoin: a study of the disposition effect." *Digital Finance* ([arXiv](https://arxiv.org/abs/2010.12415)) | Bitcoin investors showed the effect, but not in every period: its strength changed with the market. | **C** |

**What this means for TraderBoard:** this is the best-proven habit, and it's found in crypto too. Warning while a position is still open (the Positions page) is the right time, because that's when the trader can still act.

---

## 3. Taking more risk after a loss (break-even and house money)

**Used in:**
- the Behaviour page (measures `size_after_loss` and `size_later_in_day`);
- the habit "Bigger trades after a loss";
- the Trends page line "size after a loss";
- the Rule Test rule "no trade bigger than × my usual size".

| Study | Found | Market |
|---|---|---|
| Thaler & Johnson (1990). "Gambling with the house money and trying to break even." *Management Science* | After a loss, people take bets that offer a chance to get back to even. After a gain, they gamble more freely with "house money". | L |
| Coval & Shumway (2005). "Do behavioral biases affect prices?" *Journal of Finance* | Futures traders who lost in the morning took more risk in the afternoon. | F |
| Liu, Tsai, Wang & Zhu (2010). "Prior consequences and subsequent risk taking." *Management Science* | Taiwan futures traders took more risk in the afternoon after morning gains (house money). | F |
| Imas (2016). "The realization effect: Risk-taking after realized versus paper losses." *American Economic Review* | After a *closed* loss, people take less risk. After a loss that's still open, they take more. | L |

**What this means for TraderBoard:** risk changes after losses, but the direction differs between studies. That's why each trader is measured against their own history, never a fixed rule (see BEHAVIOR_METHOD.md).

---

## 4. Trading too much (overconfidence and overtrading)

**Used in:** the habit "Unusually busy days", the Rule Test rule "at most N trades a day", and the fee lines on P&L Breakdown and the Dashboard.

| Study | Found | Market |
|---|---|---|
| Odean (1999). "Do investors trade too much?" *American Economic Review* | The stocks investors bought did worse than the ones they sold, even before costs. | S |
| Barber & Odean (2000). "Trading is hazardous to your wealth." *Journal of Finance* | The households that traded most earned about 11.4% a year, against 17.9% for the market. Costs ate the difference. | S |
| Barber & Odean (2001). "Boys will be boys: Gender, overconfidence, and common stock investment." *Quarterly Journal of Economics* | Overconfident traders, measured here through gender, traded more and earned less. | S |
| Glaser & Weber (2007). "Overconfidence and trading volume." *Geneva Risk and Insurance Review* | Investors who thought themselves above average traded more. | S |
| Barber, Lee, Liu & Odean (2009). "Just how much do individual investors lose by trading?" *Review of Financial Studies* | Individual investors in Taiwan lost about 3.8% a year in total by trading, much of it to costs. | S |
| Barber, Lee, Liu & Odean (2014). "The cross-section of speculator skill: Evidence from day trading." *Journal of Financial Markets* | Fewer than 1% of day traders earned steady profits. | S |
| Chague, De-Losso & Giovannetti (2019). "Day trading for a living?" Working paper, SSRN | Of people who day-traded Brazil's index futures for 300+ days, about 97% lost money. | F |

**What this means for TraderBoard:** fees are where overtrading shows up in money. The P&L Breakdown's "Fees took 31% of what your winning trades made" line is this research in one sentence.

---

## 5. Speed: trading again right after a loss

**Used in:** the habit "Trading again soon after a loss", the Behaviour measure `reentry_speed`, and the Rule Test rule "wait N minutes after a losing trade".

The studies in sections 3 and 7 (Thaler & Johnson; Coval & Shumway; Lo, Repin & Steenbarger) show that losses change the next decision.

There's less direct research on *how quickly* traders re-enter after a loss, the popular idea of "revenge trading". BEHAVIOR_METHOD.md therefore shows the speed measure but never scores it. Keep saying so honestly. It's also a chance for TraderBoard to publish its own findings once there are enough customers (with their permission).

---

## 6. Attention, FOMO, herding and "lottery" coins

**Used in:** not yet. This is the biggest gap, and it matters most in crypto.

| Study | Found | Market |
|---|---|---|
| Bikhchandani, Hirshleifer & Welch (1992). "A theory of fads, fashion, custom, and cultural change as informational cascades." *Journal of Political Economy* | People copy others and ignore what they know themselves. | Theory |
| Barber & Odean (2008). "All that glitters: The effect of attention and news on the buying behavior of individual and institutional investors." *Review of Financial Studies* | Individual investors buy what grabs their attention: news, big moves, high volume. | S |
| Da, Engelberg & Gao (2011). "In search of attention." *Journal of Finance* | Google searches measure retail attention, and attention-driven buying pushes prices up, then back. | S |
| Barber, Huang, Odean & Schwarz (2022). "Attention-induced trading and returns: Evidence from Robinhood users." *Journal of Finance* | App users piled into the same top-movers, and those stocks then did badly. | S |
| Kumar (2009). "Who gambles in the stock market?" *Journal of Finance* | Some investors prefer cheap, lottery-like stocks and lose on them. | S |
| Barberis & Huang (2008). "Stocks as lotteries." *American Economic Review* | Explains why lottery-like assets are overpriced. | Theory |
| Bali, Cakici & Whitelaw (2011). "Maxing out: Stocks as lotteries and the cross-section of expected returns." *Journal of Financial Economics* | Stocks that had huge one-day jumps did worse afterwards. | S |
| Gao & Lin (2015). "Do individual investors treat trading as a fun and exciting gambling activity?" *Review of Financial Studies* | When big lotteries were running, retail trading fell, so trading partly replaces gambling. | S |
| Kristoufek (2013). "BitCoin meets Google Trends and Wikipedia." *Scientific Reports* | Search interest and Bitcoin's price move together. | **C** |
| Bouri, Gupta & Roubaud (2019). "Herding behaviour in cryptocurrencies." *Finance Research Letters* | Crypto traders herd, and more so when uncertainty is high. | **C** |
| Liu & Tsyvinski (2021). "Risks and returns of cryptocurrency." *Review of Financial Studies* | Crypto returns follow momentum and investor attention more than usual market factors. | **C** |

**What this could add to TraderBoard:** two new habits, measured on the trader's own trades.
- **Chasing:** buying a coin soon after it has jumped a lot.
- **Lottery coins:** how much of the money and the losses sits in small meme coins.

Both need prices at the time of each trade, which matches the plan to add prices later.

---

## 7. Feelings, mood, sleep and the body

**Used in:** the day note's mood and sleep fields, the Review's "feelings from notes", and the habit "Late-night trades".

| Study | Found | Market |
|---|---|---|
| Lo & Repin (2002). "The psychophysiology of real-time financial risk processing." *Journal of Cognitive Neuroscience* | Even experienced traders showed strong body reactions (heart rate, skin) during market events. | F (lab) |
| Lo, Repin & Steenbarger (2005). "Fear and greed in financial markets: A clinical study of day-traders." *American Economic Review* | Traders who reacted more strongly to gains and losses did worse. | S |
| Kuhnen & Knutson (2005). "The neural basis of financial risk taking." *Neuron* | Different brain areas push towards risk-seeking and towards risk-avoiding mistakes. | L |
| Coates & Herbert (2008). "Endogenous steroids and financial risk taking on a London trading floor." *PNAS* | Traders' morning testosterone predicted their profit that day; cortisol rose with uncertainty. | F |
| Fenton-O'Creevy, Soane, Nicholson & Willman (2011). "Thinking, feeling and deciding: The influence of emotions on the decision making and performance of traders." *Journal of Organizational Behavior* | Better traders noticed their emotions and managed them, rather than avoiding them. | Bank traders |
| Seo & Barrett (2007). "Being emotional during decision making—good or bad?" *Academy of Management Journal* | People who felt strongly but could *name* their feelings decided better. | Stock simulation |
| Killgore, Balkin & Wesensten (2006). "Impaired decision making following 49 h of sleep deprivation." *Journal of Sleep Research* | Lack of sleep led to riskier choices. | L |
| Venkatraman, Huettel, Chuah, Payne & Chee (2011). "Sleep deprivation biases the neural mechanisms underlying economic preferences." *Journal of Neuroscience* | After lost sleep, people focused more on gains and less on losses. | L |
| Kamstra, Kramer & Levi (2000). "Losing sleep at the market: The daylight saving anomaly." *American Economic Review* | Whole markets did worse after the clocks changed and people lost an hour of sleep. | S |
| Hirshleifer & Shumway (2003). "Good day sunshine: Stock returns and the weather." *Journal of Finance* | Sunny mornings went with better market returns: mood moves money. | S |
| Edmans, García & Norli (2007). "Sports sentiment and stock returns." *Journal of Finance* | Markets fell after national football defeats. | S |

**What this means for TraderBoard:** "name it" (Seo & Barrett) is the scientific case for the mood check-in. The research supports the habit "Late-night trades" (fatigue) and the sleep field in day notes.

---

## 8. Leverage and retail derivatives

**Used in:** the Risk page's "Result by leverage" table.

| Study | Found | Market |
|---|---|---|
| Heimer & Simsek (2019). "Should retail investors' leverage be limited?" *Journal of Financial Economics* | After US limits on forex leverage, retail traders lost less, mainly because they traded less. | F (forex) |
| Heimer (2016), section 2 | Social pressure makes leveraged traders hold losers longer. | F (forex) |

**What this means for TraderBoard:** when a trader's results get worse as leverage goes up, the Risk page should say so plainly. It already does.

---

## 9. Do traders learn?

**Used in:** the Trends page ("Are you getting better?").

| Study | Found | Market |
|---|---|---|
| Feng & Seasholes (2005). "Do investor sophistication and trading experience eliminate behavioral biases in financial markets?" *Review of Finance* | Experience reduced the reluctance to sell at a loss, but didn't remove it. | S |
| Nicolosi, Peng & Zhu (2009). "Do individual investors learn from their trading experience?" *Journal of Financial Markets* | Investors adjusted to what they experienced and slowly improved. | S |
| Seru, Shumway & Stoffman (2010). "Learning by trading." *Review of Financial Studies* | Investors became better at avoiding the disposition effect, but many learned mainly by giving up and leaving. | S |

**What this means for TraderBoard:** improvement is real but slow, and quitting often stands in for learning. The Trends page's month-by-month view, and showing progress in money, are how TraderBoard keeps traders learning instead of leaving.

---

## 10. Tools that help: rules, commitment and keeping track

**Used in:** the Rule Test, the Review's "one rule to try next week" (planned), phone alerts, and the day note.

| Study | Found | Market |
|---|---|---|
| Gollwitzer (1999). "Implementation intentions: Strong effects of simple plans." *American Psychologist* | "If X happens, I will do Y" plans make people much more likely to act as they meant to. | L |
| Harkin et al. (2016). "Does monitoring goal progress promote goal attainment? A meta-analysis." *Psychological Bulletin* | Tracking progress helps people reach goals, more so when it's written down or shared. | Meta-analysis |
| Weber & Camerer (1998), section 2 | Closing positions automatically removed much of the disposition effect. | L |

**What this means for TraderBoard:** this is the scientific case for the product's loop:
1. see the habit;
2. test a rule on your own trades (the Rule Test);
3. commit to it ("if I lose, I wait 30 minutes");
4. track whether you kept it.

---

## 11. Crypto: does the stock-market research hold?

In short: **mostly yes, and often more strongly.**
- The disposition effect: Schatzmann & Haslhofer, 2023.
- Herding: Bouri et al., 2019.
- Attention-driven prices: Kristoufek, 2013; Liu & Tsyvinski, 2021.

What's different in crypto:
- the market never closes, so late-night trading is common;
- leverage is high, which makes losses bigger and faster;
- there are many small coins that behave like lottery tickets.

A note on quality: much of the crypto behaviour research is surveys or theses rather than studies of real trades. A 2024 survey of Brazilian and Portuguese crypto investors found more overconfidence among those who buy crypto. TraderBoard's strength is that it measures *real trades*, which most crypto studies can't.

---

## 12. Reviews of the whole field

Recent systematic reviews screened between 27 and 172 papers, depending on the question. They agree that the most studied biases are:
- overconfidence;
- herding;
- loss aversion and the disposition effect.

Start with a 2025 systematic review and meta-analysis of behavioural biases in investment decisions (PubMed Central, PMC12576316). Then read Barberis & Thaler (2003) and Hirshleifer (2015).

---

## 13. How to grow this library

1. **Where to search:** Google Scholar, SSRN, NBER, and Scopus (through a university library).
2. **Search terms:**
   - "disposition effect" + cryptocurrency, futures or day traders;
   - "house money" or "break-even effect" + traders;
   - "overtrading" or "trading frequency" + individual investors;
   - "attention" + retail trading + cryptocurrency;
   - "sleep deprivation" + risk taking;
   - "implementation intentions" + financial behaviour.
3. **Keep a study only if:**
   - it uses real trades or a proper experiment;
   - it's published in a peer-reviewed journal, or is a well-cited working paper;
   - it measures a behaviour TraderBoard can see in a trader's own trades.
4. **For each new study:** add one line to the right section, with what it found, the market, and the TraderBoard page it supports.
5. **Later:** a customer-facing page, "The research behind TraderBoard", with one card per habit. Each card would say what it is, the main study, and how TraderBoard measures it in your trades. Arabic first.

---

# Added on 2026-12-22

Each study below was found in Crossref, and its line was written from its published abstract, not from the full paper. Many links go to the free working-paper version, whose year can differ from the journal's.

### The strategies' books and studies

Every strategy a customer can choose (`artifacts/trader-behavior/src/lib/strategies.ts`) rests on at least one book and one study. They are kept by hand in
`scripts/research-library/strategies.json`: what each one says in one line, and which strategies it is about. After a change there, run
`node scripts/research-library/strategies.mjs`; it adds them to the library without searching again. The studies' findings come from their abstracts.
The books' lines say what a book is about; the 7 to 8% rule of O'Neil and the Connors tests were checked in several descriptions, not in the books.

## 14. Checking too often (myopic loss aversion)

| Study | Found | Market |
|---|---|---|
| Benartzi & Thaler (1995). "Myopic loss aversion and the equity premium puzzle." *Quarterly Journal of Economics* ([source](https://doi.org/10.3386/w4369)) | People who feel losses more than gains, and look at their money often, find risk harder to bear than people who look rarely. | Theory |
| Larson, List & Metcalfe (2016). "Can myopic loss aversion explain the equity premium puzzle? Evidence from a natural field experiment with professional traders." *NBER working paper* ([source](https://doi.org/10.3386/w22605)) | Professional traders who saw prices less often invested 33% more in risky assets and made 53% more profit. | F |

## 15. Success that makes you too sure (overconfidence)

| Study | Found | Market |
|---|---|---|
| Gervais & Odean (2001). "Learning to be overconfident." *Review of Financial Studies* ([source](https://doi.org/10.2139/ssrn.36313)) | Traders take too much credit for their wins, become too sure of themselves, and then trade too aggressively. | Theory |
| Statman, Thorley & Vorkink (2006). "Investor overconfidence and trading volume." *Review of Financial Studies* ([source](https://doi.org/10.2139/ssrn.168472)) | People trade more after the market has gone up, which fits growing confidence. | S |
| Odean (1998). "Volume, volatility, price, and profit when all traders are above average." *Journal of Finance* ([source](https://doi.org/10.2139/ssrn.94141)) | When traders are too sure of what they know, they trade more and end up worse off. | Theory |
| Fenton-O'Creevy, Nicholson, Soane & Willman (2003). "Trading on illusions: Unrealistic perceptions of control and trading performance." *Journal of Occupational and Organizational Psychology* ([source](https://doi.org/10.1348/096317903321208880)) | Of 107 professional traders, those who most believed they controlled chance events performed worse and earned less. | F |

## 16. Holding on because of what you already put in (sunk cost)

| Study | Found | Market |
|---|---|---|
| Hafenbrack, Kinias & Barsade (2014). "Debiasing the mind through meditation: Mindfulness and the sunk-cost bias." *Psychological Science* ([source](https://doi.org/10.5465/ambpp.2013.11582abstract)) | After 15 minutes of mindfulness, people were better at letting go of something that had already cost them. | L |
| Strahilevitz, Odean & Barber (2011). "Once burned, twice shy: How naive learning, counterfactuals, and regret affect the repurchase of stocks previously sold." *Journal of Marketing Research* ([source](https://doi.org/10.2139/ssrn.611267)) | Investors go back to stocks that gave them a win and avoid ones that hurt them. This did not improve their results. | S |

## 17. Trading for the thrill

| Study | Found | Market |
|---|---|---|
| Grinblatt & Keloharju (2009). "Sensation seeking, overconfidence, and trading activity." *Journal of Finance* ([source](https://doi.org/10.3386/w12223)) | Investors who seek thrills, and those who are too sure of themselves, trade more often. | S |
| Dorn & Sengmueller (2009). "Trading as entertainment?" *Management Science* ([source](https://doi.org/10.2139/ssrn.891438)) | Clients who enjoy gambling or dealing with money traded about 1.5 times as much as those who do not. | S |
| Delfabbro, King & Williams (2021). "The psychology of cryptocurrency trading: Risk and protective factors." *Journal of Behavioral Addictions* ([source](https://doi.org/10.1556/2006.2021.00037)) | A review that links crypto trading risks to gambling: fear of missing out, constant thinking about it, and regret. | C |
| Andrade, Odean & Lin (2016). "Bubbling with excitement: An experiment." *Review of Finance* ([source](https://doi.org/10.2139/ssrn.2024549)) | People who watched an exciting video before trading pushed prices into bigger bubbles. | L |

## 18. Copying others and social trading

| Study | Found | Market |
|---|---|---|
| Apesteguia, Oechssler & Weidenholzer (2020). "Copy trading." *Management Science* ([source](https://doi.org/10.1287/mnsc.2019.3508)) | Seeing how well others did made people take more risk. Being able to copy them made it even stronger. | L |
| Han, Hirshleifer & Walden (2022). "Social transmission bias and investor behavior." *Journal of Financial and Quantitative Analysis* ([source](https://doi.org/10.3386/w24281)) | People talk about their wins more than their losses, so risky trading looks better than it is and spreads. | Theory |

## 19. Too much in one place

| Study | Found | Market |
|---|---|---|
| Goetzmann & Kumar (2008). "Equity portfolio diversification." *Review of Finance* ([source](https://doi.org/10.3386/w8686)) | Most individual investors held too few different stocks, and it cost most of them money. | S |
| Anderson (2013). "Trading and under-diversification." *Quarterly Journal of Finance* ([source](https://doi.org/10.2139/ssrn.871435)) | Investors who put most of their money in a few stocks traded more and did worse. | S |

## 20. Round numbers

| Study | Found | Market |
|---|---|---|
| Bhattacharya, Holden & Jacobsen (2012). "Penny wise, dollar foolish: Buy-sell imbalances on and around round numbers." *Management Science* ([source](https://doi.org/10.1287/mnsc.1110.1364)) | Traders buy just below round prices and sell just above them. This costs them close to $1 billion a year. | S |
| Urquhart (2017). "Price clustering in Bitcoin." *Economics Letters* ([source](https://doi.org/10.2139/ssrn.3001719)) | More than 10% of Bitcoin prices ended in 00, far more than other endings. | C |

## 21. Believing the last results will go on

| Study | Found | Market |
|---|---|---|
| Greenwood & Shleifer (2014). "Expectations of returns and expected returns." *Review of Financial Studies* ([source](https://doi.org/10.3386/w18686)) | Investors expect the best returns after prices have already gone up, which is when models expect less. | S |
| Rabin & Vayanos (2010). "The gambler's and hot-hand fallacies: Theory and applications." *Review of Economic Studies* ([source](https://doi.org/10.2139/ssrn.954636)) | People see patterns in random results: they expect a short run to turn, and a long run to continue. | Theory |
| Malmendier & Nagel (2011). "Depression babies: Do macroeconomic experiences affect risk taking?" *Quarterly Journal of Economics* ([source](https://doi.org/10.3386/w14813)) | What people lived through changes how much risk they take, and recent results count most. | S |

## 22. Looking away from bad news

| Study | Found | Market |
|---|---|---|
| Karlsson, Loewenstein & Seppi (2009). "The ostrich effect: Selective attention to information." *Journal of Risk and Uncertainty* ([source](https://doi.org/10.2139/ssrn.772125)) | Investors check their accounts more when markets rise, and look away when they fall. | S |
| Sicherman, Loewenstein, Seppi & Utkus (2016). "Financial attention." *Review of Financial Studies* ([source](https://doi.org/10.2139/ssrn.2339287)) | Account logins fell by 9.5% after the market went down. | S |

## 23. Hearing only what you want to hear

| Study | Found | Market |
|---|---|---|
| Nickerson (1998). "Confirmation bias: A ubiquitous phenomenon in many guises." *Review of General Psychology* ([source](https://doi.org/10.1037/1089-2680.2.2.175)) | A review: people look for, and read, evidence in ways that support what they already believe. | R |
| Cookson, Engelberg & Mullins (2023). "Echo chambers." *Review of Financial Studies* ([source](https://doi.org/10.31235/osf.io/n2q9h)) | Among 400,000 users of a trading network, optimists were 5 times more likely to follow other optimists. Beliefs formed this way went with lower returns. | S |

## 24. When trading becomes too easy

| Study | Found | Market |
|---|---|---|
| Barber & Odean (2002). "Online investors: Do the slow die first?" *Review of Financial Studies* ([source](https://doi.org/10.2139/ssrn.219242)) | Investors who moved online traded more and did worse: from beating the market by over 2% a year to trailing it by over 3%. | S |

## 25. Tired and stressed minds

| Study | Found | Market |
|---|---|---|
| Kandasamy et al. (2014). "Cortisol shifts financial risk preferences." *PNAS* ([source](https://doi.org/10.1073/pnas.1317908111)) | Raising a stress hormone for 8 days made people avoid risk more. | L |
| Hirshleifer, Levi, Lourie & Teoh (2019). "Decision fatigue and heuristic analyst forecasts." *Journal of Financial Economics* ([source](https://doi.org/10.3386/w24293)) | The more forecasts analysts made in a day, the less accurate they became and the more shortcuts they took. | S |

## 26. Stop-losses

| Study | Found | Market |
|---|---|---|
| Fischbacher, Hoffmann & Schudy (2017). "The causal effect of stop-loss and take-gain orders on the disposition effect." *Review of Financial Studies* ([source](https://doi.org/10.1093/rfs/hhx016)) | People who could set automatic stop-losses held their losers less, because they closed more of them. | L |
| Kaminski & Lo (2014). "When do stop-loss rules stop losses?" *Journal of Financial Markets* ([source](https://doi.org/10.2139/ssrn.968338)) | Whether a stop-loss rule helps depends on how prices behave. Some rules added to returns in US stocks from 1950 to 2004. | S |

## 27. Pump-and-dump groups

| Study | Found | Market |
|---|---|---|
| Li, Shin & Wang (2018). "Cryptocurrency pump-and-dump schemes." *SSRN working paper* ([source](https://doi.org/10.2139/ssrn.3267041)) | Prices jump for a short time and quickly fall back. Prices often rise before the signal, which points to money moving from outsiders to insiders. | C |

## 28. How feelings change money decisions

| Study | Found | Market |
|---|---|---|
| Lerner, Small & Loewenstein (2004). "Heart strings and purse strings: Carryover effects of emotions on economic decisions." *Psychological Science* ([source](https://doi.org/10.1111/j.0956-7976.2004.00679.x)) | Sadness or disgust from something unrelated changed the prices people would buy and sell at. | L |
| Kuhnen & Knutson (2011). "The influence of affect on beliefs, preferences, and financial decisions." *Journal of Financial and Quantitative Analysis* ([source](https://doi.org/10.1017/s0022109011000123)) | Excitement made people take more risk and feel surer of themselves. Anxiety did the opposite. | L |
| Frydman, Barberis, Camerer, Bossaerts & Rangel (2014). "Using neural data to test a theory of investor utility: An application to realization utility." *Journal of Finance* ([source](https://doi.org/10.3386/w18562)) | Brain scans showed a burst of pleasure when people sold at a gain, which helps explain why winners are sold early. | L |

## 29. Options and other risky products

| Study | Found | Market |
|---|---|---|
| Bauer, Cosemans & Eichholtz (2009). "Option trading and individual investor performance." *Journal of Banking & Finance* ([source](https://doi.org/10.2139/ssrn.965810)) | Most investors lost much more on options than on stocks, through bad timing and high costs. | F |
