import { loadLang, say } from "@/lib/say";
import { useEffect, useRef, type ComponentType, type MouseEvent, type ReactNode } from "react";
import { Switch, Route, Redirect, useLocation, useParams, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { I18nProvider } from "@/lib/i18n";
import { ThemeProvider } from "@/lib/theme-context";
import { ClerkProvider, SignIn, SignUp, Show, useAuth, useClerk } from "@clerk/react";
import { shadcn } from "@clerk/themes";

import { Check } from "lucide-react";
import { Foot, OrNews, StartOrLook } from "@/components/Front";
import { LanguageMenu } from "@/components/Languages";
import { Loading } from "@/components/Loading";
import { Logo } from "@/components/Logo";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { CountVisits, useNoCounting } from "@/components/CountVisits";
import { SignedOut } from "@/components/SignedOut";
import { langHere, linkTo, thisPage } from "@/lib/address";
import { inExample, leaveExample } from "@/lib/example";
import { firstLang } from "@/lib/languages";
import { later, Meanwhile } from "@/lib/later";
import { canWrite, clerkProxyUrl, clerkPublishableKey } from "@/lib/runtime-config";
import { isPage, usePageTitle } from "@/lib/page-title";
import { inviteCode } from "@/lib/place";
import { signInWords } from "@/lib/sign-in-words";

// Each page loads when it is first opened, so the site starts fast on a phone. What everybody waits for stays small: whatever only
// members see belongs in Members.tsx.
const Landing = later(() => import("@/pages/Landing"));
const WhatYouGet = later(() => import("@/pages/WhatYouGet"));
/** The habits are where many come from a search, so they bring only what they say themselves, and are drawn once all of it is here. */
const Habits = later(() => import("@/pages/Habits").then(async m => { await m?.ready; return m; }));
/** The others say more than the words that came with those two (loadLang), so theirs come along. Without them a page opens in English words. */
const page = <P extends object = {}>(load: () => Promise<{ default: ComponentType<P> }>) => later(async () => (await Promise.all([load(), loadLang(firstLang(), true).catch(() => {})]))[0]);
const Members = page(() => import("@/Members"));
export const Library = page(() => import("@/pages/Library"));
export const StrategyGuide = page(() => import("@/pages/StrategyGuide"));
export const About = page(() => import("@/pages/About"));
export const Newsletter = page(() => import("@/pages/Newsletter"));
export const Contact = page(() => import("@/pages/Contact"));
export const Privacy = page(() => import("@/pages/Legal").then(m => ({ default: m.Privacy })));
export const Terms = page(() => import("@/pages/Legal").then(m => ({ default: m.Terms })));
export const NotFound = page(() => import("@/pages/not-found"));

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
    socialButtonsBlockButton: "border border-[#5A6A96] bg-[#14203C] hover:bg-[#263255] text-white",
    formButtonPrimary: "bg-white hover:bg-neutral-200 !text-brand max-md:h-11",
    // The boxes to type in need an edge that can be seen. On a phone they are finger-high, and text of 16px keeps an iPhone from zooming in.
    formFieldInput: "border !border-[#5A6A96] !bg-[#14203C] text-white max-md:h-11 max-md:text-base",
    footerAction: "bg-transparent",
    dividerLine: "bg-[#263255]",
    alert: "bg-[#14203C] border-[#263255]",
    otpCodeFieldInput: "border !border-[#5A6A96] !bg-[#14203C] text-white",
    formFieldRow: "gap-2",
    main: "gap-4",
  },
};

/** Signing in always leads to the customer's own account. */
function useOutOfExample() {
  useEffect(() => { if (inExample) leaveExample(window.location.pathname.slice(basePath.length)); }, []);
}

/** Draws the page again as soon as the sign-in service is ready. The form itself listens for that only once, and would wait forever if the service were quicker than the page. */
const useFormReady = () => void useAuth().isLoaded;

/** Around both forms: the way back to the first page, the choice of language, and help for whoever can't get in. */
const FormPage = ({ children }: { children: ReactNode }) => (
  <main className="relative flex min-h-screen flex-col items-center justify-center gap-6 bg-brand px-4 pb-8 pt-16">
    <div className="dark absolute end-3 top-3 text-white"><LanguageMenu /></div>
    <a href={`${basePath}/`} className="text-brand-cream"><Logo size={34} /></a>
    {children}
    {canWrite && <a href={`${basePath}/contact?about=joining`} className="inline-flex min-h-10 items-center text-sm text-white/85 underline underline-offset-4 hover:text-white">{say("Trouble getting in? Write to us")}</a>}
  </main>
);

function SignInPage() {
  useOutOfExample();
  useNoCounting();
  useFormReady();
  usePageTitle(say("Sign in"));
  return (
    <FormPage>
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} fallback={<div className="text-brand-cream"><Loading /></div>} />
    </FormPage>
  );
}

function SignUpPage() {
  useOutOfExample();
  useNoCounting();
  useFormReady();
  usePageTitle(say("Create your account"));
  // What joining means: beside the form on a computer, under it on a phone.
  const why = [say("It’s free during the beta, and no card is needed."), say("Connections are read-only. We refuse any key that can withdraw money."), say("No other user can see your trades."), say("Delete your account and all your data at any time.")];
  return (
    <FormPage>
      <div className="grid w-full max-w-5xl grid-cols-[minmax(0,1fr)] justify-items-center gap-6 lg:grid-cols-[minmax(0,1fr)_27.5rem] lg:gap-x-16">
        <p className="max-w-md text-balance text-center text-white/85 lg:self-end lg:justify-self-start lg:text-start lg:font-name lg:text-4xl lg:font-bold lg:leading-tight lg:text-white">{inviteCode.get() ? say("You’re invited. Create your account and come straight in.") : say("Join the list, and we’ll email you when your place is ready.")}</p>
        <div className="w-full lg:col-start-2 lg:row-span-2 lg:row-start-1"><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} fallback={<div className="text-brand-cream"><Loading /></div>} /></div>
        <ul className="max-w-md space-y-3 text-sm leading-relaxed text-white/90 lg:justify-self-start lg:text-base">
          {why.map(line => <li key={line} className="flex gap-3"><Check className="mt-0.5 h-5 w-5 shrink-0 text-[#e0c485]" aria-hidden />{line}</li>)}
        </ul>
      </div>
    </FormPage>
  );
}

/** A link to another open page draws it in place of this one, without loading the site again. So it has to start at its top. */
const up = (e: MouseEvent) => { if (e.defaultPrevented && e.target instanceof Element && e.target.closest("a")) window.scrollTo({ top: 0, behavior: "instant" }); };

/** A page shown to visitors who are not signed in: the page itself, with a way back, and at its end the way to join or to look around, and to all the others. `news`: the newsletter too, except where someone types an address already. */
function PublicPage({ children, news = true }: { children: ReactNode; news?: boolean }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border">
        <div className="max-w-6xl mx-auto flex max-md:flex-wrap items-center gap-2 sm:gap-4 max-md:gap-y-1 px-4 py-3 max-md:pb-1.5">
          <a href={linkTo("/")} className="me-auto"><Logo size={28} className="logo-paper" /></a>
          <nav className="flex max-md:order-last max-md:w-full max-md:justify-between max-md:[&>a]:py-2.5 items-center gap-3 sm:gap-4 text-sm">
            <LanguageMenu />
            <a href={linkTo("/library")} className="hover:text-primary">{say("Library")}</a>
            <a href={linkTo("/about")} className="hover:text-primary">{say("About")}</a>
            <SignedOut><a href={`${basePath}/sign-in`} className="hover:text-primary">{say("Sign in")}</a></SignedOut>
          </nav>
          <SignedOut><a href={`${basePath}/sign-up`} className="rounded-lg bg-primary px-2.5 py-1.5 text-sm text-primary-foreground max-md:py-2.5 sm:px-3">{say("Join the list")}</a></SignedOut>
        </div>
      </header>
      <main className="flex-1 px-4 py-6" onClick={up}>{children}</main>
      <SignedOut>
        <section className="dark bg-brand text-white"><div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
          <h2 className="max-w-[30ch] text-balance font-name text-3xl font-bold leading-tight sm:text-4xl">{say("Your trades already hold the answers. We put them on one board, in plain words.")}</h2>
          <StartOrLook className="mt-7" />
          <p className="mt-4 text-sm text-white/90">{say("By invitation, and free during the beta. No card, no trading signals.")}</p>
          {news && <OrNews className="mt-9" />}
        </div></section>
      </SignedOut>
      <Foot className="max-w-6xl px-4 sm:px-4" />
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

/** /invite/CODE: keeps the code and goes on to signing up. Whoever is signed in already goes on to their own first page from there. */
function InviteLink() {
  const { code = "" } = useParams<{ code: string }>(), [, go] = useLocation();
  useEffect(() => { inviteCode.keep(code.slice(0, 20)); go("/sign-up", { replace: true }); }, [code, go]);
  return null;
}

/** Goes on only once it is certain who this is: a member's own link must not end on the sign-in page. */
const GoOn = ({ to }: { to: string }) => (useAuth().isLoaded ? <Redirect to={to} /> : <Loading full />);

/** What everyone may open: visitors, and people who signed up and wait for their place. */
export function OpenPages({ home, other }: { home: ComponentType; other: string }) {
  const [path] = useLocation();
  usePageTitle(/^\/(what-you-get|habits(\/.*)?)?$/.test(path) ? null : undefined);
  return (
  <Meanwhile show={<Loading full />}>
    <Switch>
      <Route path="/" component={home} />
      <Route path="/what-you-get" component={WhatYouGet} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/terms" component={Terms} />
      {/* The habits, the research library, the strategies, About, the newsletter and Contact are public. */}
      <Route path="/habits/:which?">{({ which }) => <PublicPage><Habits which={which} /></PublicPage>}</Route>
      <Route path="/strategy-guide">{() => <PublicPage><StrategyGuide open /></PublicPage>}</Route>
      <Route path="/library">{() => <PublicPage><Library open /></PublicPage>}</Route>
      <Route path="/about">{() => <PublicPage><About /></PublicPage>}</Route>
      <Route path="/newsletter">{() => <PublicPage news={false}><Newsletter /></PublicPage>}</Route>
      <Route path="/contact">{() => <PublicPage news={false}><Contact /></PublicPage>}</Route>
      <Route>{() => (isPage(path) ? <GoOn to={other} /> : <PublicPage><NotFound open /></PublicPage>)}</Route>
    </Switch>
  </Meanwhile>
  );
}

/** A member at an address that names a language: main.tsx takes it out wherever the browser remembers who is signed in. Here only the sign-in service knew, so the page opens once more without it. */
function InOwnLanguage() {
  useEffect(() => window.location.replace(thisPage(null)), []);
  return <Loading full />;
}

function AppRoutes() {
  const members = <Meanwhile show={<Loading full />}><Members /></Meanwhile>, named = langHere();
  // Open to everyone, signed in or not.
  if (inExample) return members;
  return (
    <>
      <Show when="signed-in">{named ? <InOwnLanguage /> : members}</Show>
      {/* /ar/library is the library, in Arabic. */}
      <WouterRouter base={named ? `/${named}` : ""}>
        <Show when="signed-out"><CountVisits /></Show>
        <SignedOut wait={<Loading full />}>
          <OpenPages home={Landing} other="/sign-in" />
        </SignedOut>
      </WouterRouter>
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
      localization={signInWords()}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <Switch>
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/sign-up/*?" component={SignUpPage} />
          <Route path="/invite/:code" component={InviteLink} />
          <Route component={AppRoutes} />
        </Switch>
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
