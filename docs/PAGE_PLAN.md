# TraderBoard: a plan for every page

Written 20 December 2026, after opening all 20 pages with the demo account (430 crypto trades over six months).

**The rule for every page.** Each page answers **one question a trader actually asks**, using **their own trades**, and says what the answer means **in one plain sentence** at the top. No trading signals and no buy or sell advice. Every page works in all five languages, with Arabic laid out right to left.

Sentences in quotes show the kind of sentence a page would write; their numbers are examples, not demo results.

Size: **S** = under a day, **M** = one to two days, **L** = three days or more.

---

## Fix first (small, and wrong today)

| Page | Problem today | Fix |
|---|---|---|
| Plans | Says "$29/month" and "free for now" | Show 49 SAR a month and what it includes |
| Calendar | Opens on last month, not this month | Open on the current month |
| Heatmaps | Opens on 2025, an empty year | Open on the year of your latest trades |
| Behavior | Opens with a market "Fear & Greed" chart | Move it to Fundamentals, where market context belongs |
| News, Fundamentals, Backtest and others | Headings and text in English only | Translate every heading and sentence |

---

## Analytics

### 1. Dashboard. "How much did I make, and what did my habits cost?"
- **Now:** five money tiles, a breakdown and a table by coin. This is done and works well.
- **Add:** one line under the tiles naming this month's costliest habit, linked to the trades behind it. **S**

### 2. Review. "How did my week or month go, and what stood out?"
- **Now:** good. It has totals, the five habits, best and worst days, and feelings from notes.
- **Add:**
  - **One rule to try next week**, taken from the costliest habit. For example: "Wait 30 minutes after a loss."
  - Next week, show **whether you kept it** and what it saved.

  **M**

### 3. Calendar. "Which days cost me, and what happened on them?"
- **Now:** the result for each day, and month totals.
- **Add:**
  - Small marks on each day for the habits that happened (quick re-entry, late night, busy day).
  - A mood dot from the day note.
  - A sentence such as "Your 5 worst days had 23 habit trades between them."

  **M**

### 4. Strategy & Assets. "Which coins and markets make me money, and which only make fees?"
- **Now:** a useful table by exchange and pair.
- **Add:**
  - A plain summary at the top, for example "Spot lost $122, futures lost $612, and $389 of it was fees."
  - A flag on pairs where **fees ate the whole profit**.
  - Results by **leverage** (1x, 3x, 5x, 10x) and by **long or short**.
  - How much of each coin's result came from habit trades.

  **M**

### 5. Heatmaps. "When do I trade best and worst?"
- **Now:** coloured squares with no explanation.
- **Add:**
  - A grid of **hour of day × weekday**, in your own time zone, showing the result after fees.
  - A sentence such as "Trades opened after 10 pm lost $480 in six months."

  **M**

---

## Trading

### 6. Trades. "What exactly did I do?"
- **Now:** a good list with a summary.
- **Add:**
  - Each trade shows **which habit it fell under**, for example "Re-entered 6 minutes after a loss".
  - A filter by habit.
  - The mood from that day's note.

  **M**

### 7. Behavior. "Do I have the biases research links to losing money?"
- **Now:** strong. It has the score, the two research patterns and the studies they come from.
- **Add:**
  - The **score month by month**, so the trader can see change.
  - The market chart moves away (see "Fix first").

  **S–M**

### 8. Risk. "How bad can it get, and am I taking more risk than I think?"
- **Now:** Sharpe, Sortino, VaR and an "asset correlation" table. That's jargon most traders won't understand.
- **Change to plain answers:**
  - Deepest fall from your best point, and how many days it took to recover.
  - Longest losing streak.
  - Average loss compared with average win.
  - Whether your **biggest trades** are much bigger than your usual size.
  - Result by leverage.
- Move the expert ratios into a folded "For experts" section. Drop the correlation table.

  **M**

### 9. P&L Breakdown. "Where did my money come from, and where did it go?"
- **Now:** the page only says "Coming Soon".
- **Build the full profit-and-loss table, month by month** (Sellerboard's strongest page):
  - Rows: winning trades, losing trades, fees per exchange, funding, result, and "of which habits".
  - Columns: the last six months side by side, plus the total.

  **L**

### 10. Income Statement. "What is the full statement for one period?"
- **Now:** good. It has gross, fees and net, by exchange and by market.
- **Add:**
  - A **"cost of habits"** line.
  - A **fee check per exchange**: the fee rate you actually paid compared with the exchange's standard rate. This is Sellerboard's "money back" idea.
  - Replace the general tips with numbers from the trader's own fees.

  **S–M**

### 11. Trends. "Am I getting better?"
- **Now:** four charts with no explanation.
- **Change to month-by-month lines:**
  - result
  - cost of habits
  - behaviour score
  - average size after a loss

  Each line gets one sentence, for example "Habit cost fell from $548 in July to $116 in December."

  **M**

---

## Data

### 12. Import. "How do I get my trades in?"
- **Now:** clear and works.
- **Add:**
  - A list of past imports (file, date, trades added).
  - A warning about **gaps**, for example "No trades from 3 to 19 October. Is a file missing?"

  **S**

### 13. Source Health. "Is my data complete and correct?"
- **Now:** shows the site's own systems (database, price feed). That means nothing to a trader.
- **Change to a check of the trader's own data:**
  - Trades missing a close time or fees.
  - First and last trade per exchange.
  - Duplicate trades that were skipped.
  - Open trades older than 30 days, which may have been forgotten.

  **M**

---

## Portfolio

### 14. Positions. "What is open now, and is it turning into a held loser?"
- **Now:** a list of open trades, with unrealised profit always shown as $0.
- **Add:**
  - How long each position has been open, compared with **how long you usually hold a winner**.
  - A warning once it passes twice that time.
  - Its size compared with your usual size.
  - Live prices can come later.

  **M**

### 15. Backtest. "What if I had followed my own rules?"
- **Now:** a moving-average strategy tester on Bitcoin prices. That's a market tool, which goes against "no signals".
- **Change to a rule test on the trader's own trades.** Pick rules such as:
  - "no trade within 30 minutes after a loss"
  - "at most 5 trades a day"
  - "no trading between midnight and 6 am"

  It removes the trades that break the rule and shows the result that's left. It uses only real trades and makes no guesses.

  **L**

### 16. Plans. "What do I get, and what does it cost?"
- **Now:** outdated prices.
- **Change:** 49 SAR a month, what's included, and how the trial works. **S**

---

## Other

### 17. Reports. "Give me something to save or share."
- **Now:** a general summary with export buttons.
- **Change to a one-page monthly statement, in Arabic or English, as a PDF:**
  - money
  - what habits cost
  - behaviour score
  - the rule for next month

  **M**

### 18. News. "Did big news days change how I traded?"
- **Now:** "No news articles available", in English only.
- **Change:**
  - A list of big market days (US inflation figures, Fed decisions, days Bitcoin moved more than 5%).
  - Next to each one: **your trades, result and habits on that day compared with a normal day**.
  - Headlines only for the coins you trade.

  **M–L**

### 19. Fundamentals. "What was the market doing while I traded?"
- **Now:** general market numbers that aren't tied to the trader.
- **Change:**
  - Show the market's move in your period next to your result. For example: "Bitcoin fell 8% this month. You lost $305, mostly on longs."
  - Upcoming market events, each with how you traded the last time.
  - Fear & Greed moves here.

  **M**

### 20. Settings. "How do I set this up for me?"
- **Now:** fine.
- **Add "My rules":**
  - most trades a day
  - wait time after a loss
  - no-trading hours

  These rules feed the phone alerts, the Review page and the rule test. **S–M**

---

## Suggested order

1. **Fix first** list (one day).
2. **P&L Breakdown**, the empty page and the strongest Sellerboard idea.
3. **Backtest → rule test**, which shows traders money they can keep.
4. **Risk** and **Trends** in plain words.
5. **Positions** and **Source Health**.
6. **Calendar**, **Trades** and **Heatmaps** habit marks.
7. **Strategy & Assets**, **Income Statement** and **Review** additions.
8. **News**, **Fundamentals**, **Reports** and **Settings → My rules**.
