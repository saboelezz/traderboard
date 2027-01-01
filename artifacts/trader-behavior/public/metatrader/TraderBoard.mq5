//+------------------------------------------------------------------+
//| TraderBoard: your trades, live on your own board.                 |
//|                                                                  |
//| This add-on only reads and sends. It has no function that opens, |
//| changes or closes a trade, it works with Algo Trading switched    |
//| off, and it never sees your password.                            |
//|                                                                  |
//| One source for both versions: save it as TraderBoard.mq4 to      |
//| compile it for MetaTrader 4. What it sends is read by            |
//| artifacts/api-server/src/lib/metatrader-feed.ts.                 |
//+------------------------------------------------------------------+
#property copyright   "Basira Business Solutions. LLC"
#property link        "https://traderboard.io"
#property version     "1.00"
#property description "Sends your trades to your own TraderBoard. It only reads: it cannot trade."
#property strict

input string Code = ""; // Your TraderBoard code

#define SITE    "https://traderboard.io"
#define CHUNK   1000    // deals in one message
#define OVERLAP 259200  // seconds sent again each time (3 days), so nothing is missed

struct Deal
  {
   long              position;
   long              time;
   long              since;   // from when on it is news: orders of MetaTrader 4 that still run always are
   int               type;
   int               entry;
   string            symbol;
   double            lots;
   double            price;
   double            profit;
   double            commission;
   double            swap;
   double            fee;
   long              ticket;
  };

bool     known    = false; // TraderBoard has told us what it already has
long     from     = 0;     // deals from this server time on are new to it
int      older    = -1;    // how many deals there were before that time; -1: not counted yet
string   sent     = "";    // what the list of deals looked like when it was last sent
bool     timed    = false; // the difference between the server's clock and UTC is known
long     offset   = 0;
long     sentWith = 0;     // the difference the last deals were sent with
datetime wait     = 0;     // nothing is sent before this local time
int      pause    = 60;

//+------------------------------------------------------------------+
int OnInit()
  {
   known = false; from = 0; older = -1; sent = ""; timed = false; wait = 0;
   Say(StringLen(Code) == 0 ? "Paste your TraderBoard code: right-click the chart, Expert list, Properties, Inputs." : "Connecting...");
   EventSetTimer(2);
   return(INIT_SUCCEEDED);
  }

void OnDeinit(const int reason)
  {
   EventKillTimer();
   Comment("");
  }

void OnTick()
  {
#ifdef __MQL4__
   offset = (long)TimeCurrent() - (long)TimeGMT(); // only right in the moment a price comes in
   timed = true;
#endif
  }

void OnTimer()
  {
   if(StringLen(Code) == 0 || AccountInfoInteger(ACCOUNT_LOGIN) == 0 || !TerminalInfoInteger(TERMINAL_CONNECTED))
      return;
#ifdef __MQL5__
   offset = (long)TimeTradeServer() - (long)TimeGMT();
   timed = true;
#endif
   string now = Stamp();
   // Summer time, or the clock was not known before: every time is read again.
   bool moved = timed && sent != "" && MathAbs((double)(offset - sentWith)) > 600;
   bool changed = now != sent || moved;
   if(TimeLocal() < wait && (!changed || !known || pause < 0))
      return;
   if(!known)
     {
      string answer = "";
      if(!Send("", answer))
         return;
      long since = Number(answer, "since");
      from = since > OVERLAP ? since - OVERLAP : 0;
      known = true;
     }
   if(!changed)
     {
      string beat = "";
      if(Send(",\"open\":" + Running() + ",\"until\":" + (string)(long)TimeCurrent(), beat))
         Good();
      return;
     }
   if(moved)
      from = 0;
   if(SendDeals())
     {
      sent = now;
      sentWith = offset;
      Good();
     }
  }

//+------------------------------------------------------------------+
//| Every position with something new, with all of its deals          |
//+------------------------------------------------------------------+
bool SendDeals()
  {
   Deal all[];
   int total = Read(all);
   if(older >= 0 && Before(all, total, from) != older)
      from = 0; // the terminal found more of the history, or MetaTrader 4 was set to a longer period
   long fresh[][2], order[][2];
   ArrayResize(fresh, total);
   ArrayResize(order, total);
   int news = 0, n = 0;
   for(int i = 0; i < total; i++)
      if(all[i].position != 0 && all[i].since >= from)
        {
         fresh[news][0] = all[i].position;
         fresh[news][1] = 0;
         news++;
        }
   ArrayResize(fresh, news);
   if(news > 1)
      ArraySort(fresh);
   for(int i = 0; i < total; i++)
      if(all[i].position == 0 ? all[i].time >= from : Has(fresh, news, all[i].position))
        {
         order[n][0] = all[i].position;
         order[n][1] = i;
         n++;
        }
   ArrayResize(order, n);
   if(n > 1)
      ArraySort(order);

   string deals = "", per = "", seen = "|", answer = "";
   int inside = 0;
   for(int k = 0; k < n && !IsStopped(); k++)
     {
      int at = (int)order[k][1];
      if(inside >= CHUNK && order[k][0] != order[k - 1][0])
        {
         if(!Send(",\"deals\":[" + deals + "],\"per\":{" + per + "}", answer))
            return(false);
         deals = ""; per = ""; seen = "|"; inside = 0;
        }
      if(inside > 0)
         StringAdd(deals, ",");
      StringAdd(deals, Text(all[at]));
      inside++;
      if(all[at].symbol != "" && StringFind(seen, "|" + all[at].symbol + "|") < 0)
        {
         StringAdd(seen, all[at].symbol + "|");
         double step = SymbolInfoDouble(all[at].symbol, SYMBOL_TRADE_TICK_SIZE), worth = SymbolInfoDouble(all[at].symbol, SYMBOL_TRADE_TICK_VALUE);
         if(step > 0 && worth > 0)
            StringAdd(per, (per == "" ? "" : ",") + Quoted(all[at].symbol) + ":" + Figure(worth / step));
        }
     }
   if(IsStopped())
      return(false);
   long until = (long)TimeCurrent();
   if(!Send(",\"deals\":[" + deals + "],\"per\":{" + per + "},\"open\":" + Running() + ",\"until\":" + (string)until, answer))
      return(false);
   from = until > OVERLAP ? until - OVERLAP : 0;
   older = Before(all, total, from);
   return(true);
  }

int Before(const Deal &all[], const int total, const long time)
  {
   int count = 0;
   for(int i = 0; i < total; i++)
      if(all[i].since < time)
         count++;
   return(count);
  }

bool Has(const long &sorted[][2], const int size, const long value)
  {
   int low = 0, high = size - 1;
   while(low <= high)
     {
      int middle = (low + high) / 2;
      if(sorted[middle][0] == value)
         return(true);
      if(sorted[middle][0] < value)
         low = middle + 1;
      else
         high = middle - 1;
     }
   return(false);
  }

//+------------------------------------------------------------------+
//| What the two versions of MetaTrader tell in their own way         |
//+------------------------------------------------------------------+
#ifdef __MQL5__
#define VERSION 5

string Stamp()
  {
   HistorySelect(0, TimeCurrent() + 86400);
   return((string)HistoryDealsTotal());
  }

int Read(Deal &all[])
  {
   HistorySelect(0, TimeCurrent() + 86400);
   int total = HistoryDealsTotal();
   ArrayResize(all, total);
   for(int i = 0; i < total; i++)
     {
      ulong ticket = HistoryDealGetTicket(i);
      all[i].ticket     = (long)ticket;
      all[i].position   = HistoryDealGetInteger(ticket, DEAL_POSITION_ID);
      all[i].time       = HistoryDealGetInteger(ticket, DEAL_TIME);
      all[i].since      = all[i].time;
      all[i].type       = (int)HistoryDealGetInteger(ticket, DEAL_TYPE);
      all[i].entry      = (int)HistoryDealGetInteger(ticket, DEAL_ENTRY);
      all[i].symbol     = HistoryDealGetString(ticket, DEAL_SYMBOL);
      all[i].lots       = HistoryDealGetDouble(ticket, DEAL_VOLUME);
      all[i].price      = HistoryDealGetDouble(ticket, DEAL_PRICE);
      all[i].profit     = HistoryDealGetDouble(ticket, DEAL_PROFIT);
      all[i].commission = HistoryDealGetDouble(ticket, DEAL_COMMISSION);
      all[i].swap       = HistoryDealGetDouble(ticket, DEAL_SWAP);
      all[i].fee        = HistoryDealGetDouble(ticket, DEAL_FEE);
     }
   return(total);
  }

string Running()
  {
   string list = "";
   for(int i = 0; i < PositionsTotal(); i++)
      if(PositionGetTicket(i) > 0)
         StringAdd(list, (list == "" ? "" : ",") + "[\"" + (string)PositionGetInteger(POSITION_IDENTIFIER) + "\"," + Figure(PositionGetDouble(POSITION_PRICE_CURRENT)) + ","
                   + Figure(PositionGetDouble(POSITION_PROFIT)) + "," + Figure(PositionGetDouble(POSITION_SWAP)) + "]");
   return("[" + list + "]");
  }
#endif

#ifdef __MQL4__
#define VERSION 4

string Stamp()
  {
   long open = 0;
   for(int i = 0; i < OrdersTotal(); i++)
      if(OrderSelect(i, SELECT_BY_POS, MODE_TRADES) && OrderType() <= OP_SELL)
         open += OrderTicket();
   return((string)OrdersHistoryTotal() + "/" + (string)open);
  }

// MetaTrader 4 keeps a trade as one order: it is sent as the two deals it was.
void Add(Deal &all[], int &n, const bool closing)
  {
   int type = OrderType();
   all[n].ticket     = OrderTicket();
   all[n].position   = type <= OP_SELL ? OrderTicket() : 0;
   all[n].time       = (long)(closing ? OrderCloseTime() : OrderOpenTime());
   all[n].since      = type > OP_SELL ? all[n].time : OrderCloseTime() == 0 ? 4102444800 : (long)OrderCloseTime();
   all[n].type       = type == 6 ? 2 : type == 7 ? 3 : closing ? 1 - type : type;
   all[n].entry      = closing ? 1 : 0;
   all[n].symbol     = type <= OP_SELL ? OrderSymbol() : "";
   all[n].lots       = type <= OP_SELL ? OrderLots() : 0;
   all[n].price      = type <= OP_SELL ? (closing ? OrderClosePrice() : OrderOpenPrice()) : 0;
   bool paid         = closing || type > OP_SELL;
   all[n].profit     = paid ? OrderProfit() : 0;
   all[n].swap       = paid ? OrderSwap() : 0;
   all[n].commission = paid || OrderCloseTime() == 0 ? OrderCommission() : 0;
   all[n].fee        = 0;
   n++;
  }

int Read(Deal &all[])
  {
   int past = OrdersHistoryTotal(), running = OrdersTotal(), n = 0;
   ArrayResize(all, past * 2 + running);
   for(int i = 0; i < past; i++)
      if(OrderSelect(i, SELECT_BY_POS, MODE_HISTORY))
        {
         int type = OrderType();
         if(type <= OP_SELL || type == 6 || type == 7)
            Add(all, n, false);
         if(type <= OP_SELL)
            Add(all, n, true);
        }
   for(int i = 0; i < running; i++)
      if(OrderSelect(i, SELECT_BY_POS, MODE_TRADES) && OrderType() <= OP_SELL)
         Add(all, n, false);
   return(n);
  }

string Running()
  {
   string list = "";
   for(int i = 0; i < OrdersTotal(); i++)
      if(OrderSelect(i, SELECT_BY_POS, MODE_TRADES) && OrderType() <= OP_SELL)
         StringAdd(list, (list == "" ? "" : ",") + "[\"" + (string)OrderTicket() + "\"," + Figure(OrderClosePrice()) + "," + Figure(OrderProfit()) + "," + Figure(OrderSwap()) + "]");
   return("[" + list + "]");
  }
#endif

//+------------------------------------------------------------------+
//| Sending                                                          |
//+------------------------------------------------------------------+
bool Send(const string more, string &answer)
  {
   string body = "{\"v\":1,\"mt\":" + (string)VERSION + ",\"login\":\"" + (string)AccountInfoInteger(ACCOUNT_LOGIN) + "\",\"currency\":" + Quoted(AccountInfoString(ACCOUNT_CURRENCY))
                 + (timed ? ",\"offset\":" + (string)offset : "") + ",\"balance\":" + Figure(AccountInfoDouble(ACCOUNT_BALANCE)) + ",\"credit\":" + Figure(AccountInfoDouble(ACCOUNT_CREDIT))
                 + ",\"equity\":" + Figure(AccountInfoDouble(ACCOUNT_EQUITY)) + more + "}";
   string came = "";
   char data[], result[];
   int size = StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   if(size > 0)
      ArrayResize(data, size - 1); // without the closing zero
   ResetLastError();
   int status = WebRequest("POST", SITE + "/api/metatrader/feed", "Content-Type: application/json\r\nX-TraderBoard-Code: " + Code + "\r\n", 15000, data, result, came);
   if(status == 200)
     {
      answer = CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);
      long next = Number(answer, "next");
      pause = next >= 2 && next <= 600 ? (int)next : 60;
      wait = TimeLocal() + pause;
      return(true);
     }
   int error = GetLastError();
   // A pause below zero: nothing goes out before it is over, not even a new trade.
   pause = -1;
   wait = TimeLocal() + (status == 401 || status == 422 || status == 429 ? 60 : 20);
   if(status == -1 && (error == 4014 || error == 4060 || error == 5200))
      Say("One step left. In MetaTrader open Tools, Options, Expert Advisors, tick \"Allow WebRequest for listed URL\" and add " + SITE);
   else if(status == 401)
      Say("This code is not known. Copy it again from My Data on TraderBoard.");
   else if(status == 422)
      Say("Your account's currency can't be turned into dollars yet. Please write to us.");
   else
      Say("TraderBoard can't be reached right now. Trying again by itself. (" + (string)status + "/" + (string)error + ")");
   return(false);
  }

void Good() { Say("Connected. Last sent " + TimeToString(TimeLocal(), TIME_MINUTES | TIME_SECONDS)); }
void Say(const string text) { Comment("TraderBoard: " + text); }

string Text(const Deal &d)
  {
   return("[\"" + (string)d.position + "\"," + (string)d.time + "," + (string)d.type + "," + (string)d.entry + "," + Quoted(d.symbol) + "," + Figure(d.lots) + "," + Figure(d.price) + ","
          + Figure(d.profit) + "," + Figure(d.commission) + "," + Figure(d.swap) + "," + Figure(d.fee) + ",\"" + (string)d.ticket + "\"]");
  }

string Quoted(const string text)
  {
   string s = text;
   StringReplace(s, "\\", "\\\\");
   StringReplace(s, "\"", "\\\"");
   return("\"" + s + "\"");
  }

string Figure(const double value) { return(MathIsValidNumber(value) ? DoubleToString(value, 8) : "0"); }

// A whole number out of an answer like {"ok":true,"since":1767000000,"next":10}.
long Number(const string text, const string name)
  {
   int at = StringFind(text, "\"" + name + "\":");
   return(at < 0 ? 0 : StringToInteger(StringSubstr(text, at + StringLen(name) + 3, 20)));
  }
//+------------------------------------------------------------------+
