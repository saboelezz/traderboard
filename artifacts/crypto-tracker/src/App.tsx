import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SettingsProvider } from "@/lib/settings-context";
import { Layout } from "@/components/Layout";
import Dashboard from "@/pages/Dashboard";
import Trades from "@/pages/Trades";
import Positions from "@/pages/Positions";
import Analytics from "@/pages/Analytics";
import Insights from "@/pages/Insights";
import Import from "@/pages/Import";
import ApiStatus from "@/pages/ApiStatus";
import Settings from "@/pages/Settings";
import Risk from "@/pages/Risk";
import Backtest from "@/pages/Backtest";
import Plans from "@/pages/Plans";
import Diagnostics from "@/pages/Diagnostics";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30000,
    },
  },
});

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/trades" component={Trades} />
        <Route path="/positions" component={Positions} />
        <Route path="/analytics" component={Analytics} />
        <Route path="/insights" component={Insights} />
        <Route path="/import" component={Import} />
        <Route path="/api-status" component={ApiStatus} />
        <Route path="/settings" component={Settings} />
        <Route path="/risk" component={Risk} />
        <Route path="/backtest" component={Backtest} />
        <Route path="/plans" component={Plans} />
        <Route path="/diagnostics" component={Diagnostics} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <SettingsProvider>
            <Router />
            <Toaster />
          </SettingsProvider>
        </WouterRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
