import type { ComponentType } from "react";
import { Redirect, Route, Switch, useLocation, useSearch } from "wouter";
import { About, Contact, Library, Newsletter, NotFound, OpenPages, Privacy, StrategyGuide, Terms } from "@/App";
import { useNoCounting } from "@/components/CountVisits";
import { Door } from "@/components/Door";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ExampleSettings, OwnAccountOnly } from "@/components/Example";
import { AppLayout } from "@/components/layout/AppLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { inExample } from "@/lib/example";
import { later, Meanwhile } from "@/lib/later";
import { lastStatement } from "@/lib/results-options";
import { fullOnly, useView } from "@/lib/view";

/**
 * Everything behind the sign-in, and the example accounts. It is a part of its own, loaded only for whoever gets in, so that visitors
 * do not wait for what they cannot see. Each page loads when it is first opened; a new page also gets a line in lib/ahead.ts.
 */
const CoinPage = later(() => import("@/pages/CoinPage"));
const TradeView = later(() => import("@/pages/TradeView"));
const Dashboard = later(() => import("@/pages/Dashboard"));
const Calendar = later(() => import("@/pages/Calendar"));
const Strategies = later(() => import("@/pages/Strategies"));
const Assets = later(() => import("@/pages/Assets"));
const DayView = later(() => import("@/pages/DayView"));
const Trades = later(() => import("@/pages/Trades"));
const Behavior = later(() => import("@/pages/Behavior"));
const Review = later(() => import("@/pages/Review"));
const Risk = later(() => import("@/pages/Risk"));
const Trends = later(() => import("@/pages/Trends"));
const Import = later(() => import("@/pages/Import"));
const PnlBreakdown = later(() => import("@/pages/PnlBreakdown"));
const CashFlow = later(() => import("@/pages/CashFlow"));
const Expenses = later(() => import("@/pages/Expenses"));
const Reports = later(() => import("@/pages/Reports"));
const Payments = later(() => import("@/pages/Payments"));
const News = later(() => import("@/pages/News"));
const Fundamentals = later(() => import("@/pages/Fundamentals"));
const SourceHealth = later(() => import("@/pages/SourceHealth"));
const Research = later(() => import("@/pages/Research"));
const MyStrategy = later(() => import("@/pages/MyStrategy"));
const Admin = later(() => import("@/pages/Admin"));
const Settings = later(() => import("@/pages/Settings"));
const Positions = later(() => import("@/pages/Positions"));
const Backtest = later(() => import("@/pages/Backtest"));
const Plans = later(() => import("@/pages/Plans"));
const InviteFriends = later(() => import("@/pages/InviteFriends"));
const Feedback = later(() => import("@/pages/Feedback"));
const LiteDashboard = later(() => import("@/lite/LiteDashboard"));
const LiteProfit = later(() => import("@/lite/LiteProfit"));
const LiteTrades = later(() => import("@/lite/LiteTrades"));
const LiteBehavior = later(() => import("@/lite/LiteBehavior"));
const LiteAssets = later(() => import("@/lite/LiteAssets"));
const LiteNews = later(() => import("@/lite/LiteNews"));
const Waiting = later(() => import("@/components/Waiting"));
/** The short messages in the corner. The first one can only follow a click, so they come once the page stands. */
const Toaster = later(() => import("@/components/ui/toaster").then(m => ({ default: m.Toaster })));
const PageLoading = () => <div className="space-y-4" aria-busy="true"><Skeleton className="h-9 w-48" /><Skeleton className="h-96 rounded-xl" /></div>;

/** In the example account, pages that need an account of your own say so. */
const own = <T,>(page: T) => (inExample ? OwnAccountOnly : page);

/** Strategies and Assets were one page until 2026-12-25; its old links open the right one. */
function OldStrategy() {
  const q = new URLSearchParams(window.location.search), view = q.get("view");
  q.delete("view");
  return <Redirect to={`${view === "assets" || view === "balance" ? "/assets" : "/strategies"}${q.size ? `?${q}` : ""}`} replace />;
}

/** One address, drawn for the view the customer chose (lib/view.ts). A link that asks for more than Lite shows gets the full page. */
const inView = (Lite: ComponentType, Full: ComponentType) => function InView() {
  const lite = useView() === "lite", [path] = useLocation(), search = useSearch();
  return lite && !fullOnly(path, search) ? <Lite /> : <Full />;
};
const HOME = inView(LiteDashboard, Dashboard), PNL = inView(LiteProfit, PnlBreakdown), CALENDAR = inView(LiteProfit, Calendar), TRADES = inView(LiteTrades, Trades), BEHAVIOR = inView(LiteBehavior, Behavior), ASSETS = inView(LiteAssets, Assets), NEWS = inView(LiteNews, News);

function SignedInApp() {
  useNoCounting();
  const [location] = useLocation();
  return (
    <AppLayout>
      <ErrorBoundary page={location}>
      <Meanwhile show={<PageLoading />}>
      <Switch>
        <Route path="/" component={HOME} />
        <Route path="/calendar" component={CALENDAR} />
        <Route path="/strategies" component={Strategies} />
        <Route path="/assets" component={ASSETS} />
        <Route path="/strategy" component={OldStrategy} />
        {/* The heat maps are the year view of Profit & Loss, Calendar; old links open it. */}
        <Route path="/heatmaps">{() => <Redirect to="/calendar?view=year" />}</Route>
        <Route path="/day/:date" component={DayView} />
        <Route path="/trades" component={TRADES} />
        <Route path="/trade/:id" component={TradeView} />
        <Route path="/coin/:coin" component={CoinPage} />
        <Route path="/behavior" component={BEHAVIOR} />
        <Route path="/review" component={Review} />
        {/* The two questions before trading are at the top of the dashboard since 2026-12-25; phone alerts open this address. */}
        <Route path="/check-in">{() => <Redirect to="/?check-in=1" replace />}</Route>
        <Route path="/privacy" component={Privacy} />
        <Route path="/terms" component={Terms} />
        <Route path="/risk" component={Risk} />
        <Route path="/pnl-breakdown">{() => <Redirect to={`/income${window.location.search}`} replace />}</Route>
        <Route path="/statements">{() => <Redirect to={`${lastStatement()}${window.location.search}`} replace />}</Route>
        <Route path="/income" component={PNL} />
        <Route path="/cash-flow" component={CashFlow} />
        <Route path="/expenses" component={Expenses} />
        <Route path="/trends" component={Trends} />
        <Route path="/import" component={Import} />
        <Route path="/reports" component={Reports} />
        <Route path="/payments" component={Payments} />
        <Route path="/news" component={NEWS} />
        <Route path="/fundamentals" component={Fundamentals} />
        <Route path="/research" component={Research} />
        {/* A habit has an open page too. A member sees the same habit with their own results. */}
        <Route path="/habits/:which?">{({ which }) => <Redirect to={which ? `/research?habit=${which}` : "/research"} replace />}</Route>
        <Route path="/library"><Library /></Route>
        <Route path="/strategy-guide"><StrategyGuide /></Route>
        <Route path="/my-strategy" component={MyStrategy} />
        <Route path="/about" component={About} />
        <Route path="/newsletter" component={Newsletter} />
        <Route path="/admin" component={own(Admin)} />
        <Route path="/health" component={SourceHealth} />
        <Route path="/settings" component={inExample ? ExampleSettings : Settings} />
        <Route path="/positions" component={Positions} />
        <Route path="/backtest" component={Backtest} />
        <Route path="/plans" component={Plans} />
        <Route path="/feedback" component={own(Feedback)} />
        {/* A member writes on the Feedback page, where the answers stand too. */}
        <Route path="/contact">{() => (inExample ? <Contact /> : <Redirect to="/feedback" replace />)}</Route>
        <Route path="/invite" component={own(InviteFriends)} />
        {/* For visitors; a member has the real thing. */}
        <Route path="/what-you-get">{() => <Redirect to="/" replace />}</Route>
        <Route><NotFound /></Route>
      </Switch>
      </Meanwhile>
      </ErrorBoundary>
    </AppLayout>
  );
}

/** The example is open to everyone; the rest opens for whoever has a place, and who still waits for one sees the open pages. */
export default function Members() {
  return (
    <>
      {inExample ? <SignedInApp /> : <Door waiting={<OpenPages home={Waiting} other="/" />}><SignedInApp /></Door>}
      <Meanwhile><Toaster /></Meanwhile>
    </>
  );
}
