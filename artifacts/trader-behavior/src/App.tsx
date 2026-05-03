import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/lib/i18n";
import { ThemeProvider } from "@/lib/theme-context";

import { AppLayout } from "@/components/layout/AppLayout";
import Dashboard from "@/pages/Dashboard";
import Calendar from "@/pages/Calendar";
import StrategyAssets from "@/pages/StrategyAssets";
import Heatmaps from "@/pages/Heatmaps";
import DayView from "@/pages/DayView";
import Trades from "@/pages/Trades";
import Behavior from "@/pages/Behavior";
import Risk from "@/pages/Risk";
import PnlBreakdown from "@/pages/PnlBreakdown";
import Trends from "@/pages/Trends";
import Import from "@/pages/Import";
import Reports from "@/pages/Reports";
import News from "@/pages/News";
import Fundamentals from "@/pages/Fundamentals";
import SourceHealth from "@/pages/SourceHealth";
import Settings from "@/pages/Settings";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

function Router() {
  return (
    <AppLayout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/calendar" component={Calendar} />
        <Route path="/strategy" component={StrategyAssets} />
        <Route path="/heatmaps" component={Heatmaps} />
        <Route path="/day/:date" component={DayView} />
        <Route path="/trades" component={Trades} />
        <Route path="/behavior" component={Behavior} />
        <Route path="/risk" component={Risk} />
        <Route path="/pnl-breakdown" component={PnlBreakdown} />
        <Route path="/trends" component={Trends} />
        <Route path="/import" component={Import} />
        <Route path="/reports" component={Reports} />
        <Route path="/news" component={News} />
        <Route path="/fundamentals" component={Fundamentals} />
        <Route path="/health" component={SourceHealth} />
        <Route path="/settings" component={Settings} />
        <Route component={NotFound} />
      </Switch>
    </AppLayout>
  );
}

function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <Router />
            </WouterRouter>
            <Toaster />
          </TooltipProvider>
        </QueryClientProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

export default App;
