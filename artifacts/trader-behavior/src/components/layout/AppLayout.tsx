import { COMPANY } from "@/lib/company";
import { canWrite } from "@/lib/runtime-config";
import { say } from "@/lib/say";
import { ReactNode, useState, useEffect, useRef } from "react";
import { Link, useLocation } from "wouter";
import { useI18n } from "@/lib/i18n";
import { useTheme } from "@/lib/theme-context";
import { Sidebar } from "./Sidebar";
import { ChooseView, FullPageNote, useSavedView } from "./ViewSwitch";

import { Bell } from "./Bell";
import { CurrencyPicker } from "./CurrencyPicker";
import { LanguageMenu, useSavedLanguage } from "@/components/Languages";
import { Look } from "./Look";
import LiveData from "@/components/LiveData";
import { ExampleBar } from "@/components/Example";
import { FeedbackButton } from "@/components/Feedback";
import { FollowTip } from "@/components/FollowTip";
import { useGuide } from "@/lib/guide";
import { later, Meanwhile } from "@/lib/later";
import { useOpenSource } from "@/lib/source-view";
import { inExample } from "@/lib/example";
import { usePageTitle } from "@/lib/page-title";
import { useDialog } from "@/lib/use-dialog";
import { useScrollMemory } from "@/lib/use-scroll";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  BookMarked, MessageSquare, Moon, Sun, ChevronDown, X, Settings, Pencil, LogOut, UserPlus, Zap,
} from "lucide-react";
import { useClerk, useUser } from "@clerk/react";

// ── Account slide-over panel ──────────────────────────────────────────────────

function AccountPanel({ onClose }: { onClose: () => void }) {
  const { signOut } = useClerk();
  const { t, lang } = useI18n();
  const { user } = useUser();
  const since = user?.createdAt ? new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { month: "long", year: "numeric" }).format(user.createdAt) : null;

  const clerkName = user?.fullName || user?.firstName || user?.primaryEmailAddress?.emailAddress || null;
  const clerkEmail = user?.primaryEmailAddress?.emailAddress || null;

  const [name, setName] = useState(() =>
    typeof window !== "undefined" ? (localStorage.getItem("tb_account_name") || "Account") : "Account"
  );
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);

  const save = () => {
    const v = draft.trim() || "Account";
    setName(v);
    localStorage.setItem("tb_account_name", v);
    setEditing(false);
  };

  const displayName = clerkName || name;
  const initials = displayName.split(" ").map((w: string) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px]" onClick={onClose} />
      <div {...useDialog(onClose)} aria-label={say("Account")} className="fixed inset-y-0 end-0 z-50 w-72 bg-card border-s border-border shadow-2xl flex flex-col outline-none">
        <div className="flex items-center justify-between px-4 py-3.5 max-md:py-2 max-md:pt-[calc(.5rem+env(safe-area-inset-top))] border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">{say("Account")}</h2>
          <button
            onClick={onClose}
            aria-label={say("Close")}
            className="h-7 w-7 max-md:h-10 max-md:w-10 flex items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-5 flex-1 overflow-y-auto">
          <div className="flex flex-col items-center gap-3 py-4">
            <div className="h-14 w-14 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold text-lg select-none">
              {initials}
            </div>
            {clerkName ? (
              <div className="flex flex-col items-center gap-1">
                <span className="font-semibold text-foreground text-sm">{displayName}</span>
                {clerkEmail && <span className="text-[11px] text-muted-foreground">{clerkEmail}</span>}
              </div>
            ) : editing ? (
              <div className="flex items-center gap-2 w-full max-w-[200px]">
                <input
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") save(); if (e.key === "Escape") { e.preventDefault(); setEditing(false); } }}
                  autoFocus
                  aria-label={say("Edit name")}
                  className="flex-1 text-sm text-center bg-background border border-border rounded px-2 py-1 outline-none focus:ring-1 focus:ring-primary"
                />
                <button onClick={save} className="text-xs text-primary hover:underline font-medium shrink-0">{say("Save")}</button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-foreground text-sm">{name === "Account" ? say(name) : name}</span>
                <button
                  onClick={() => { setDraft(name); setEditing(true); }}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                  title={say("Edit name")}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <span className="text-[11px] text-muted-foreground px-2 py-0.5 rounded-full bg-muted/50 border border-border">
              {say("TraderBoard Account")}
            </span>
          </div>

          {since && (
            <div className="bg-muted/40 rounded-lg px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">{say("Since")}</p>
              <p className="text-sm font-semibold text-foreground mt-0.5">{since}</p>
            </div>
          )}
        </div>

        <div className="border-t border-border p-3 max-md:pb-[calc(.75rem+env(safe-area-inset-bottom))] max-md:[&>*]:min-h-11 shrink-0 space-y-0.5">
          {([["/settings", say("Account Settings"), Settings], ["/invite", say("Invite friends"), UserPlus], ["/plans", t("nav.plans"), Zap], ["/feedback", t("nav.feedback"), MessageSquare], ["/about", t("nav.about"), BookMarked]] as const).map(([to, label, Icon]) => (
            <Link key={to} href={to} onClick={onClose} className="flex items-center gap-2 px-3 py-2 rounded-md text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </Link>
          ))}
          <button
            onClick={() => signOut()}
            className="flex items-center gap-2 px-3 py-2 w-full rounded-md text-sm text-rose-500 hover:bg-rose-500/10 hover:text-rose-400 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            <span>{t("nav.signOut")}</span>
          </button>
        </div>
      </div>
    </>
  );
}

// ── Top bar ───────────────────────────────────────────────────────────────────

function TopBar() {
  const { user } = useUser();
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountName, setAccountName] = useState(() =>
    typeof window !== "undefined" ? (localStorage.getItem("tb_account_name") || "Account") : "Account"
  );

  useEffect(() => {
    const onStorage = () => setAccountName(localStorage.getItem("tb_account_name") || "Account");
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const displayName = user?.fullName || user?.firstName || user?.primaryEmailAddress?.emailAddress || accountName;
  const initials = displayName.split(" ").map((w: string) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <>
      <div className="sticky top-0 z-30 h-11 bg-background/95 border-b border-border/50 backdrop-blur-sm flex items-center justify-end px-4 max-md:px-2 md:px-8 gap-1 max-md:gap-0 shrink-0">
        <LiveData />
        <FeedbackButton />
        <LanguageMenu />
        <CurrencyPicker />
        <Look />
        <Bell />
        {!inExample && <button
          onClick={() => setAccountOpen(true)}
          aria-haspopup="dialog" aria-expanded={accountOpen} aria-label={displayName === "Account" ? say(displayName) : `${say("Account")}: ${displayName}`}
          className="flex items-center gap-2 h-8 max-md:h-10 ps-1.5 pe-2.5 rounded-md hover:bg-muted transition-colors ms-0.5"
        >
          <div className="h-6 w-6 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-[10px] font-bold shrink-0 select-none">
            {initials}
          </div>
          <span className="hidden sm:block text-xs font-medium text-foreground">{displayName === "Account" ? say(displayName) : displayName}</span>
          <ChevronDown className="h-3 w-3 text-muted-foreground hidden sm:block" />
        </button>}
      </div>
      {accountOpen && <AccountPanel onClose={() => setAccountOpen(false)} />}
    </>
  );
}

const SourcePanel = later(() => import("@/components/SourcePanel"));
/** Where a clicked number comes from, beside the page. */
function Source() {
  const spec = useOpenSource();
  return spec ? <Meanwhile><SourcePanel spec={spec} /></Meanwhile> : null;
}

const NoTradesNotice = later(() => import("@/components/Guide").then(m => ({ default: m.NoTradesNotice })));
/** What to do first, for those who have no trades yet. */
const Empty = () => (useGuide().data?.trades === 0 ? <Meanwhile><NoTradesNotice /></Meanwhile> : null);
/** The boxes that open under the mouse. They come once the page stands. */
const Hints = later(() => import("@/components/Hints"));

// ── AppLayout ─────────────────────────────────────────────────────────────────

/** Pages to read or fill in, which stay narrow on a wide screen. */
const NARROW = ["/settings", "/plans", "/feedback", "/invite", "/about", "/newsletter", "/privacy", "/terms", "/import", "/health", "/research", "/library", "/strategy-guide", "/my-strategy"];

export function AppLayout({ children }: { children: ReactNode }) {
  const { dir } = useI18n(), [path] = useLocation(), view = useSavedView();
  // Advanced uses the whole screen; Lite keeps its few things close together.
  const width = view === "advanced" && !NARROW.includes(path) ? "max-w-[120rem]" : "max-w-6xl";
  useSavedLanguage();
  useScrollMemory();
  usePageTitle();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("tb_nav_collapsed") === "true");

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem("tb_nav_collapsed", String(next));
  };

  if (view === "ask") return <ChooseView />;
  return (
    <div
      dir={dir}
      className="flex min-h-[100dvh] flex-col bg-background text-foreground md:flex-row"
    >
      <Sidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
      <div className="flex-1 min-w-0 overflow-x-clip flex flex-col">
        <TopBar />
        <main className="flex-1 p-4 md:p-8">
          <div className={cn("page mx-auto w-full h-full", width)}>
            {inExample ? <ExampleBar /> : <Empty />}
            <FullPageNote />
            {view ? children : <div className="space-y-4" aria-busy="true"><Skeleton className="h-9 w-48" /><Skeleton className="h-96 rounded-xl" /></div>}
          </div>
        </main>
        {/* On a phone it ends above the bar at the bottom. */}
        <footer className="border-t border-border/60 px-4 py-4 max-md:pb-[calc(4.75rem+env(safe-area-inset-bottom))] text-xs text-muted-foreground md:px-8">
          <div className={cn("mx-auto flex flex-wrap items-center justify-between gap-x-6 gap-y-2", width)}>
            <p>{say("TraderBoard is a platform of {company}", { company: COMPANY })}. {say("Beta version")}.</p>
            <nav aria-label={say("About TraderBoard")} className="flex flex-wrap gap-x-4 gap-y-1">
              {([["/about", say("About")], ...(canWrite ? [["/newsletter", say("Newsletter")]] as const : []), ["/privacy", say("Privacy")], ["/terms", say("Terms")]] as const).map(([to, label]) => <Link key={to} href={to} className="hover:text-primary hover:underline">{label}</Link>)}
            </nav>
          </div>
        </footer>
      </div>
      <Source />
      <FollowTip />
      <Meanwhile><Hints /></Meanwhile>
    </div>
  );
}
