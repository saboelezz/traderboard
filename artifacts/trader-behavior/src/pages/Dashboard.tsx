import { say } from "@/lib/say";
import { useEffect, useState } from "react";
import { DENSITIES, setDensity, useDensity, type Density } from "@/lib/density";
import { Redirect, useSearch } from "wouter";
import { LayoutDashboard, LineChart as LineChartIcon, MousePointerClick } from "lucide-react";
import MoneyBoard, { useBoardAhead } from "@/components/MoneyBoard";
import CheckIn, { useCheckInAsked, useCheckInData } from "@/components/CheckIn";
import { LiveWorth, useLive } from "@/components/Balance";
import { inExample } from "@/lib/example";
import { useGuide } from "@/lib/guide";
import { later, Meanwhile } from "@/lib/later";
import { useI18n } from "@/lib/i18n";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import DateChooser from "@/components/DateChooser";
import { useDates } from "@/lib/use-dates";

/**
 * The dashboard, one job for each tab: see it (Overview), explore it (Interactive), build your own chart (Chart).
 * The P&L Statement and Trends have pages of their own; the tabs they once had here open those pages.
 */
type DashTab = "overview" | "interactive" | "chart";
const ChartBuilder = later(() => import("@/components/ChartBuilder"));
const Interactive = later(() => import("@/components/Interactive"));
/** For newcomers. Whoever has put it away does not load it either. */
const Guide = later(() => import("@/components/Guide").then(m => ({ default: m.Guide })));

const TABS: { key: DashTab; label: string; icon: React.ElementType }[] = [
  { key: "overview",  label: "Overview",  icon: LayoutDashboardIcon },
  { key: "interactive", label: "Interactive", icon: MousePointerClick },
  { key: "chart",     label: "Chart",     icon: LineChartIcon },
];
const MOVED: Record<string, string> = { pnl: "/income", trends: "/trends" };
const askedTab = (search: string) => new URLSearchParams(search).get("tab") ?? "";

function LayoutDashboardIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="7" height="9" x="3" y="3" rx="1" /><rect width="7" height="5" x="14" y="3" rx="1" /><rect width="7" height="9" x="14" y="12" rx="1" /><rect width="7" height="5" x="3" y="16" rx="1" />
    </svg>
  );
}

/** Asks for all that the overview shows while the guide's answer is on its way, which decides whether it is shown. */
function Ahead() {
  useBoardAhead();
  useCheckInData();
  useLive();
  return null;
}

export default function Dashboard() {
  const { t } = useI18n(), tab = askedTab(useSearch()), moved = MOVED[tab];
  const { data: guide, isPending } = useGuide(), asked = useCheckInAsked(), [cameFor] = useState(asked);
  if (moved) return <Redirect to={moved} replace />;
  if (isPending) return <>{(!tab || tab === "overview") && <Ahead />}<Skeleton className="h-64 w-full rounded-xl" /></>;
  // Before the first trade every tile would read $0, so the guide is the page.
  if (guide && guide.trades === 0 && !guide.hidden) {
    return (
      <div className="space-y-5 pb-10">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><LayoutDashboard aria-hidden className="h-6 w-6 text-primary" />{t("nav.dashboard")}</h1>
        {(asked || cameFor) && <CheckIn />}
        <Meanwhile show={<Skeleton className="h-64 rounded-xl" />}><Guide /></Meanwhile>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      {guide && !guide.hidden && <Meanwhile show={<Skeleton className="h-64 rounded-xl" />}><Guide /></Meanwhile>}
      <Overview />
    </div>
  );
}

function Overview() {
  // The tab is in the address, so Back from a month's review returns to it.
  const [activeTab, setTab] = useState<DashTab>(() => {
    const asked = askedTab(window.location.search);
    return TABS.find(x => x.key === asked)?.key ?? "overview";
  });
  const setActiveTab = (key: DashTab) => {
    setTab(key);
    const p = new URLSearchParams(window.location.search);
    if (key === "overview") p.delete("tab"); else p.set("tab", key);
    // Dates a link asked for are read by now; left in the address they would undo a later choice.
    for (const k of ["from", "to", "range"]) p.delete(k);
    const s = p.toString();
    window.history.replaceState(window.history.state, "", window.location.pathname + (s ? `?${s}` : ""));
  };
  // A link to a tab, followed while the dashboard is open.
  const search = useSearch(), checkIn = useCheckInAsked();
  useEffect(() => { const asked = checkIn ? "overview" : TABS.find(x => x.key === askedTab(search))?.key; if (asked) setTab(asked); }, [search, checkIn]);
  const [timeRange, setTimeRange] = useDates();
  const { t } = useI18n();

  return (
    <div className="space-y-0 pb-10">

      {/* ── TIME RANGE + TAB BAR ──────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><LayoutDashboard aria-hidden className="h-6 w-6 text-primary" />{t("nav.dashboard")}</h1>
        {activeTab === "overview" && <ViewSwitch />}
        {activeTab !== "overview" && <DateChooser value={timeRange} onChange={setTimeRange} />}
      </div>
      <div className="flex items-center gap-1 border-b border-border mb-5 -mx-4 md:-mx-8 px-4 md:px-8 overflow-x-auto no-scrollbar">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={cn(
              "flex items-center gap-2 px-4 max-sm:px-3 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-all shrink-0",
              activeTab === key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            {key === "interactive" ? say(label) : t(`dashboard.tabs.${key}`) || label}
          </button>
        ))}
      </div>

      {/* ── TAB CONTENT ───────────────────────────────────────────────── */}

      {/* Whoever looks at an example sees the cards first. */}
      {activeTab === "overview" && <div className="space-y-5">{!inExample && <CheckIn />}<LiveWorth /><MoneyBoard />{inExample && <CheckIn />}</div>}

      {activeTab === "interactive" && <Meanwhile show={<Skeleton className="h-96 rounded-xl" />}><Interactive range={timeRange} onDates={setTimeRange} /></Meanwhile>}

      {activeTab === "chart" && <Meanwhile show={<Skeleton className="h-96 rounded-xl" />}><ChartBuilder range={timeRange} onDates={setTimeRange} /></Meanwhile>}

    </div>
  );
}

const VIEWS: Record<Density, string> = {
  compact: "One screen: your periods on the side, their trades next to them",
  standard: "Your five periods as cards",
  comfortable: "One period at a time, large, with a chart of its days",
};
/** How the overview is laid out. The other tabs and pages look the same in every view, so it shows only here. On a phone it is in Settings only, so the numbers come first. */
function ViewSwitch() {
  const view = useDensity();
  return (
    <div className="seg text-xs max-sm:hidden! sm:ms-auto" role="group" aria-label={say("View")}>
      {DENSITIES.map(x => (
        <button key={x} type="button" onClick={() => setDensity(x)} aria-pressed={view === x} title={say(VIEWS[x])} className="px-3 py-1 font-medium capitalize text-muted-foreground">{say(x)}</button>
      ))}
    </div>
  );
}
