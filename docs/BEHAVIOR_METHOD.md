# How TraderBoard analyses behaviour

Engine: `artifacts/api-python/traderboard/evidence.py`

## Principles

1. **Compare traders with themselves.** Studies describe averages across many people, and some disagree with each other. They tell us what to test, not what a given user does.
2. **Behaviour, not results.** Profit and win rate never affect points. Closing winners early and holding losers can even raise the win rate.
3. **Show uncertainty.** Every result has a range. Without enough data, the app says so and gives no score.
4. **Cite only what was checked.** "Read" below says how much of each source was read.

## What is measured

| Measure | Question | Counts in score | Studies |
|---|---|---|---|
| Holding losers | Are losing trades held longer than winning ones? | Yes, 50% | 1, 2 |
| Size after a loss | Is a trade opened within 24 hours of a loss bigger than one after a win? Size is relative to the median of the previous 20 trades. | Yes, 50% | 3, 4 |
| Size later in the day | Are later trades bigger on days that began with a loss? | Only if "size after a loss" lacks data | 5, 6 |
| Re-entry speed | Is the next trade opened sooner after a loss than after a win? | No: no study found that tests it | none |
| Skill or luck | Is the average profit per trade after fees distinguishable from zero? | No: it is a result | 7, 8 |

## Points

For each measure, take every pairing of a loss case with a win case. Cliff's delta is the share of pairs where the loss case is higher, minus the share where it is lower.

`points = 100 x (1 - delta)`, with a maximum of 100.

- 100: no sign of the bias, or the opposite pattern
- 50: the loss case is higher in 75% of pairs
- 0: the loss case is always higher

The overall score is the plain average of the two areas. It needs both.

## Classification

Ranges come from resampling whole trading days 2,000 times, because trades on one day affect each other. They are widened (98.75% instead of 95%) because four behaviours are tested at once.

| Label | Rule |
|---|---|
| Bias found | The whole range is above 0 |
| Opposite pattern | The whole range is below 0 |
| No strong bias | The top of the range is below 0.2 |
| Unclear so far | Anything else |
| Needs data | Fewer than 20 losses or 20 wins (10 days each for the day measure), or fewer than 10 trading days |

Profiles ("Holds losers", "Raises risk after losses", "Takes more risk after wins" and so on) follow from these labels. There are no personality types: study 9 found no specific "trader personality profile".

## Period review

The review page (`artifacts/api-python/traderboard/review.py`, rules in `habits.py`) describes one period: a week, month, quarter or any dates. It does not test for a lasting habit; that needs the whole history and is done above. For each behaviour it lists the period's trades that show it, and sets their result after fees beside the trader's other trades in the same period.

| Behaviour | Rule | Why it is checked |
|---|---|---|
| Trading again soon after a loss | Opened within 30 minutes after a losing trade closed | Break-even effect: people who have lost find a chance to get even especially attractive (study 12) |
| Bigger trades after a loss | At least 1.5 times the median size of the trader's last 20 trades, within a day after a loss | Study 12; afternoon risk after morning losses (study 5) |
| Holding losers too long | A loser kept open more than twice as long as the trader's median winner of the 90 days before it | Disposition effect (studies 1 and 13) |
| Unusually busy days | At least twice the trader's usual trades per day, and at least 3 | The most active traders earned the least (study 8) |
| Late-night trades | Opened between midnight and 6 am, the trader's time | Sleep loss shifted choices towards risk in a lab task (study 14). Not tested on trading, and the study used 49 hours without sleep, so this is the weakest link. The daily note's sleep answer is the direct measure. |
| Liquidated trades | The exchange reports it closed the position by force (Binance only) | A fact, not a rule of ours. Limits on leverage reduced retail traders' losses (Heimer & Simsek 2019) |

- "Usual" is always what the trader did in the 90 days before a trade, once there are 5 trades (or 5 trading days) to go by. It never depends on the dates chosen on a page, so a trade shows the same habits everywhere and the months of a statement add up to its total.
- Groups are set side by side only with at least 5 trades on each side. Below that, the page says it is too early.
- "Cost you the most" is the behaviour whose trades lost the most in total, when their average was also worse than the other trades'.
- A period still running is compared with the same number of days of the one before.
- Mood, sleep and plan come from the daily note. Days are grouped by each answer with their result after fees. Under 5 noted days, the page calls it a hint, not a rule.

The thresholds (30 minutes, 1.5 times, twice, 3 trades, 5 trades, midnight to 6 am) are design choices, not taken from a study.

## Design choices that are not from a study

No study we found gives a validated 0-100 behaviour score. These are our own choices, and should be tested on real users:

- the points formula and the 50/50 weighting
- the minimum samples, the 0.2 cut-off, and the 24-hour and 20-trade windows

## Tests with simulated traders

- Traders built with a bias are identified, and labelled with the right one.
- Of 100 traders with no bias, 6 were flagged on at least one of the four measures.
- Of 100 loss-holders, 1 was wrongly flagged for raising risk too. An earlier version measured total risk later in the day. It was replaced because holding a loser pushes other trades later, which looked like extra risk.

This has not been tested on real traders.

## Known limits

- **Holding time has innocent causes.** A wide stop and a close target also make losers last longer.
- **Odean's own measure is not used yet.** It compares closed trades with positions still open at that moment, which needs price history for every symbol. It is the best next improvement.
- **Most studies cover stocks, futures or lab tasks,** not crypto. Study 10 found the same people trade crypto and stocks differently.
- **Close times are required.** Trades imported without one only count in "skill or luck".
- **This describes past trades.** It is not investment advice or a psychological diagnosis.

## Not included, and why

- **Emotional reactivity** (study 9): needs a daily rating of how strong emotions were. The journal only records one mood.
- **Chasing news or big price moves, and under-diversification:** need market data or the user's full portfolio.

## Studies

| # | Study | Finding used | Read |
|---|---|---|---|
| 1 | Odean (1998), *Journal of Finance* 53(5). [Link](https://faculty.haas.berkeley.edu/odean/papers/disposition/disposition.html) | On days with a sale, the average account realised 57% of gains and 36% of losses. Pooled across accounts: 14.8% and 9.8%. | Full text, relevant sections |
| 2 | Fischbacher, Hoffmann, Schudy (2017), *Review of Financial Studies* 30(6). [Link](https://ideas.repec.org/a/oup/rfinst/v30y2017i6p2110-2129..html) | Automatic selling orders reduced the bias in a lab experiment. Reminders did not. | Abstract |
| 3 | Imas (2016), *American Economic Review* 106(8). [Link](https://econpapers.repec.org/RePEc:aea:aecrev:v:106:y:2016:i:8:p:2086-2109) | People take less risk after a realised loss, and more after a paper loss. Search results describe a later replication as only partly successful. | Abstract |
| 4 | Suhonen, Saastamoinen (2018), *Management Science* 64(6). [Link](https://ideas.repec.org/a/inm/ormnsc/v64y2018i6p2797-2808.html) | Horse-race bettors took more risk after gains and less after losses. | Abstract |
| 5 | Coval, Shumway (2005), *Journal of Finance* 60(1). [Link](https://ideas.repec.org/a/bla/jfinan/v60y2005i1p1-34.html) | Chicago futures traders took above-average afternoon risk after morning losses. | Abstract |
| 6 | Liu, Tsai, Wang, Zhu (2010), *Management Science* 56(4). [Link](https://ideas.repec.org/a/inm/ormnsc/v56y2010i4p606-620.html) | In Taiwan index options, risk was above average after morning gains. | Abstract |
| 7 | Barber, Lee, Liu, Odean (2014), *Journal of Financial Markets* 18. [Link](https://ideas.repec.org/a/eee/finmar/v18y2014icp1-24.html) | Less than 1% of Taiwan day traders could reliably earn positive abnormal returns after fees. | Abstract |
| 8 | Barber, Odean (2000), *Journal of Finance* 55(2). [Link](https://econpapers.repec.org/RePEc:bla:jfinan:v:55:y:2000:i:2:p:773-806) | The households that traded most earned 11.4% a year; the market returned 17.9%. | Full text, relevant sections |
| 9 | Lo, Repin, Steenbarger (2005), *American Economic Review* 95. [Link](https://nber.org/papers/w11243) | More intense emotional reactions went with worse results. No specific trader personality profile. 80 day traders. | Search summary of abstract |
| 10 | Kogan, Makarov, Niessner, Schoar (2024), *Journal of Financial Economics* 159. [Link](https://www.nber.org/papers/w31317) | The same retail traders were contrarian in stocks but followed momentum in crypto. | Search summary of abstract |
| 11 | Heimer, Simsek (2019), *Journal of Financial Economics* 132(3). [Link](https://nber.org/papers/w24176) | A US leverage cap cut high-leverage currency traders' losses by 40%. Used for the advice on limits. | Search summary of abstract |
| 12 | Thaler, Johnson (1990), *Management Science* 36(6). [Link](https://ideas.repec.org/a/inm/ormnsc/v36y1990i6p643-660.html) | In real-money experiments, a prior gain increased risk seeking, and after a loss, chances to break even were especially attractive. | Abstract |
| 13 | Shefrin, Statman (1985), *Journal of Finance* 40(3). [Link](https://econbiz.de/Record/the-disposition-to-sell-winners-too-early-and-ride-losers-too-long-theory-and-evidence-shefrin-hersh/10005686956) | Named the disposition effect: selling winners too early and riding losers too long. | Bibliographic record and secondary sources |
| 14 | Killgore, Balkin, Wesensten (2006), *Journal of Sleep Research* 15(1). [Link](https://pubmed.ncbi.nlm.nih.gov/16489997/) | After 49.5 hours without sleep, 34 healthy adults shifted towards risky choices in the Iowa Gambling Task. | Abstract |
