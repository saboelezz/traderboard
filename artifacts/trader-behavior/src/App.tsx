import { say } from "@/lib/say";
import { lazy, Suspense, useEffect, useRef, type ComponentType, type ReactNode } from "react";
import { Switch, Route, Redirect, useLocation, useSearch, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/lib/i18n";
import { ThemeProvider } from "@/lib/theme-context";
import { ClerkProvider, SignIn, SignUp, Show, useAuth, useClerk } from "@clerk/react";
import { shadcn } from "@clerk/themes";

import { AppLayout } from "@/components/layout/AppLayout";
import { LanguageMenu } from "@/components/Languages";
import { Loading } from "@/components/Loading";
import { Logo } from "@/components/Logo";
import { ExampleSettings, OwnAccountOnly } from "@/components/Example";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Door, InviteLink, Waiting } from "@/components/Door";
import { CountVisits, useNoCounting } from "@/components/CountVisits";
import { SignedOut } from "@/components/SignedOut";
import { inExample, leaveExample } from "@/lib/example";
import { clerkProxyUrl, clerkPublishableKey } from "@/lib/runtime-config";
import { lastStatement } from "@/lib/results-options";
import { inviteCode } from "@/lib/place";
import { fullOnly, useView } from "@/lib/view";

// Each page loads when it is first opened, so the site starts fast on a phone.
const CoinPage = lazy(() => import("@/pages/CoinPage"));
const TradeView = lazy(() => import("@/pages/TradeView"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const Calendar = lazy(() => import("@/pages/Calendar"));
const Strategies = lazy(() => import("@/pages/Strategies"));
const Assets = lazy(() => import("@/pages/Assets"));
const DayView = lazy(() => import("@/pages/DayView"));
const Trades = lazy(() => import("@/pages/Trades"));
const Behavior = lazy(() => import("@/pages/Behavior"));
const Review = lazy(() => import("@/pages/Review"));
const Risk = lazy(() => import("@/pages/Risk"));
const Trends = lazy(() => import("@/pages/Trends"));
const Import = lazy(() => import("@/pages/Import"));
const PnlBreakdown = lazy(() => import("@/pages/PnlBreakdown"));
const CashFlow = lazy(() => import("@/pages/CashFlow"));
const Expenses = lazy(() => import("@/pages/Expenses"));
const Reports = lazy(() => import("@/pages/Reports"));
const Payments = lazy(() => import("@/pages/Payments"));
const News = lazy(() => import("@/pages/News"));
const Fundamentals = lazy(() => import("@/pages/Fundamentals"));
const SourceHealth = lazy(() => import("@/pages/SourceHealth"));
const Research = lazy(() => import("@/pages/Research"));
const Library = lazy(() => import("@/pages/Library"));
const StrategyGuide = lazy(() => import("@/pages/StrategyGuide"));
const MyStrategy = lazy(() => import("@/pages/MyStrategy"));
const About = lazy(() => import("@/pages/About"));
const Admin = lazy(() => import("@/pages/Admin"));
const Settings = lazy(() => import("@/pages/Settings"));
const Positions = lazy(() => import("@/pages/Positions"));
const Backtest = lazy(() => import("@/pages/Backtest"));
const Plans = lazy(() => import("@/pages/Plans"));
const InviteFriends = lazy(() => import("@/pages/InviteFriends"));
const Feedback = lazy(() => import("@/pages/Feedback"));
const NotFound = lazy(() => import("@/pages/not-found"));
const LiteDashboard = lazy(() => import("@/lite/LiteDashboard"));
const LiteProfit = lazy(() => import("@/lite/LiteProfit"));
const LiteTrades = lazy(() => import("@/lite/LiteTrades"));
const LiteBehavior = lazy(() => import("@/lite/LiteBehavior"));
const LiteAssets = lazy(() => import("@/lite/LiteAssets"));
const LiteNews = lazy(() => import("@/lite/LiteNews"));
const Privacy = lazy(() => import("@/pages/Legal").then(m => ({ default: m.Privacy })));
const Landing = lazy(() => import("@/pages/Landing"));
const WhatYouGet = lazy(() => import("@/pages/WhatYouGet"));
const Terms = lazy(() => import("@/pages/Legal").then(m => ({ default: m.Terms })));
// After a new version is published, a tab left open asks for pages that are gone: load the new version, once a minute at most.
window.addEventListener("vite:preloadError", ev => {
  if (Date.now() - Number(sessionStorage.getItem("tb_reloaded") ?? 0) < 60_000) return;
  ev.preventDefault();
  sessionStorage.setItem("tb_reloaded", String(Date.now()));
  window.location.reload();
});
const PageLoading = () => <div className="space-y-4" aria-busy="true"><Skeleton className="h-9 w-48" /><Skeleton className="h-96 rounded-xl" /></div>;

// Pages refresh their numbers when the tab comes back into view or the connection returns;
// components/LiveData.tsx reloads them whenever the data changes while a page is open.
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 20_000, refetchOnWindowFocus: true, refetchOnReconnect: true, retry: 1 } },
});
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
const clerkPubKey = clerkPublishableKey;

if (!clerkPubKey) {
  throw new Error("Missing the sign-in key: set CLERK_PUBLISHABLE_KEY on the server (or VITE_CLERK_PUBLISHABLE_KEY in development).");
}

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "none" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#ffffff",
    colorForeground: "#fafafa",
    colorMutedForeground: "#A9B2C1",
    colorDanger: "#ef4444",
    colorBackground: "#0C152C",
    colorInput: "#14203C",
    colorInputForeground: "#fafafa",
    colorNeutral: "#263255",
    fontFamily: "Inter, system-ui, sans-serif",
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[#0C152C] border border-[#263255] rounded-2xl w-[440px] max-w-full overflow-hidden shadow-2xl",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-white font-bold",
    headerSubtitle: "text-[#A9B2C1]",
    socialButtonsBlockButtonText: "text-white",
    formFieldLabel: "text-[#A9B2C1] text-sm",
    footerActionLink: "text-white hover:text-neutral-300",
    footerActionText: "text-[#A9B2C1]",
    dividerText: "text-[#A9B2C1]",
    identityPreviewEditButton: "text-white",
    formFieldSuccessText: "text-emerald-400",
    alertText: "text-white",
    logoBox: "flex justify-center py-2",
    logoImage: "h-10 w-auto",
    socialButtonsBlockButton: "border border-[#263255] bg-[#14203C] hover:bg-[#263255] text-white",
    formButtonPrimary: "bg-white hover:bg-neutral-200 !text-brand",
    formFieldInput: "bg-[#14203C] border-[#263255] text-white",
    footerAction: "bg-transparent",
    dividerLine: "bg-[#263255]",
    alert: "bg-[#14203C] border-[#263255]",
    otpCodeFieldInput: "bg-[#14203C] border-[#263255] text-white",
    formFieldRow: "gap-2",
    main: "gap-4",
  },
};

/** Signing in always leads to the customer's own account. */
function useOutOfExample() {
  useEffect(() => { if (inExample) leaveExample(window.location.pathname.slice(basePath.length)); }, []);
}

function SignInPage() {
  useOutOfExample();
  useNoCounting();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-brand px-4 py-8">
      <a href={`${basePath}/`} className="text-brand-cream"><Logo size={34} /></a>
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} fallback={<div className="text-brand-cream"><Loading /></div>} />
    </div>
  );
}

function SignUpPage() {
  useOutOfExample();
  useNoCounting();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-brand px-4 py-8">
      <a href={`${basePath}/`} className="text-brand-cream"><Logo size={34} /></a>
      <p className="max-w-md text-balance text-center text-white/85">{inviteCode.get() ? say("You’re invited. Create your account and come straight in.") : say("Join the list, and we’ll email you when your place is ready.")}</p>
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} fallback={<div className="text-brand-cream"><Loading /></div>} />
    </div>
  );
}

/** A page shown to visitors who are not signed in: the page itself, with a way back and to sign in. */
function PublicPage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="max-w-6xl mx-auto flex max-md:flex-wrap items-center justify-between gap-3 max-md:gap-y-1 px-4 py-3 max-md:pb-1.5">
          <a href={`${basePath}/`}><Logo size={28} className="logo-paper" /></a>
          <nav className="flex max-md:w-full max-md:justify-between max-md:[&>a]:py-2.5 items-center gap-3 sm:gap-4 text-sm">
            <LanguageMenu />
            <a href={`${basePath}/library`} className="hover:text-primary">{say("Library")}</a>
            <a href={`${basePath}/about`} className="hover:text-primary">{say("About")}</a>
            <SignedOut><a href={`${basePath}/sign-in`} className="rounded-lg bg-primary px-3 py-1.5 text-primary-foreground">{say("Sign in")}</a></SignedOut>
          </nav>
        </div>
      </header>
      <main className="px-4 py-6">{children}</main>
    </div>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const prevRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const unsub = addListener(({ user }) => {
      const id = user?.id ?? null;
      if (prevRef.current !== undefined && prevRef.current !== id) qc.clear();
      prevRef.current = id;
    });
    return unsub;
  }, [addListener, qc]);
  return null;
}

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
      <Suspense fallback={<PageLoading />}>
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
        <Route path="/library"><Library /></Route>
        <Route path="/strategy-guide"><StrategyGuide /></Route>
        <Route path="/my-strategy" component={MyStrategy} />
        <Route path="/about" component={About} />
        <Route path="/admin" component={own(Admin)} />
        <Route path="/health" component={SourceHealth} />
        <Route path="/settings" component={inExample ? ExampleSettings : Settings} />
        <Route path="/positions" component={Positions} />
        <Route path="/backtest" component={Backtest} />
        <Route path="/plans" component={Plans} />
        <Route path="/feedback" component={own(Feedback)} />
        <Route path="/invite" component={own(InviteFriends)} />
        {/* For visitors; a member has the real thing. */}
        <Route path="/what-you-get">{() => <Redirect to="/" replace />}</Route>
        <Route component={NotFound} />
      </Switch>
      </Suspense>
      </ErrorBoundary>
    </AppLayout>
  );
}

/** Goes on only once it is certain who this is: a member's own link must not end on the sign-in page. */
const GoOn = ({ to }: { to: string }) => (useAuth().isLoaded ? <Redirect to={to} /> : <Loading full />);

/** What everyone may open: visitors, and people who signed up and wait for their place. */
const OpenPages = ({ home, other }: { home: ComponentType; other: string }) => (
  <Suspense fallback={<Loading full />}>
    <Switch>
      <Route path="/" component={home} />
      <Route path="/what-you-get" component={WhatYouGet} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/terms" component={Terms} />
      {/* The research library, the strategies and About are public. */}
      <Route path="/strategy-guide">{() => <PublicPage><StrategyGuide open /></PublicPage>}</Route>
      <Route path="/library">{() => <PublicPage><Library open /></PublicPage>}</Route>
      <Route path="/about">{() => <PublicPage><About /></PublicPage>}</Route>
      <Route>{() => <GoOn to={other} />}</Route>
    </Switch>
  </Suspense>
);

function AppRoutes() {
  // Open to everyone, signed in or not.
  if (inExample) return <SignedInApp />;
  return (
    <>
      <Show when="signed-in">
        <Door waiting={<OpenPages home={Waiting} other="/" />}><SignedInApp /></Door>
      </Show>
      <Show when="signed-out"><CountVisits /></Show>
      <SignedOut wait={<Loading full />}>
        <OpenPages home={Landing} other="/sign-in" />
      </SignedOut>
    </>
  );
}

function ClerkProviderWrapper() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        formFieldLabel__emailAddress: say("Email address"),
        formFieldLabel__password: say("Password"),
        formFieldLabel__firstName: say("First name"),
        formFieldLabel__lastName: say("Last name"),
        formFieldInputPlaceholder__emailAddress: say("Enter your email address"),
        formFieldInputPlaceholder__password: say("Enter your password"),
        formFieldHintText__optional: say("Optional"),
        formFieldAction__forgotPassword: say("Forgot password?"),
        formButtonPrimary: say("Continue"),
        dividerText: say("or"),
        socialButtonsBlockButton: say("Continue with {name}", { name: "{{provider|titleize}}" }),
        signIn: {
          start: { title: say("Welcome back"), subtitle: say("Sign in to your trading account"), actionText: say("No account yet?"), actionLink: say("Sign up") },
        },
        signUp: {
          start: { title: say("Create your account"), subtitle: say("TraderBoard opens by invitation."), actionText: say("Already have an account?"), actionLink: say("Sign in") },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <Switch>
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />
            <Route path="/invite/:code" component={InviteLink} />
            <Route component={AppRoutes} />
          </Switch>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <ErrorBoundary full>
          <WouterRouter base={basePath}>
            <ClerkProviderWrapper />
          </WouterRouter>
        </ErrorBoundary>
      </I18nProvider>
    </ThemeProvider>
  );
}

export default App;
