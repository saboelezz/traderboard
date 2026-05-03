import { useEffect, useState, useRef } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard, ListOrdered, BrainCircuit, Download,
  Activity, Settings as SettingsIcon, Moon, Sun, Menu, X,
  ChevronLeft, ChevronRight, PanelLeft, LayoutTemplate, Globe,
  ChevronDown, TrendingUp, TrendingDown,
  Calendar, Grid3X3, ShieldAlert, PieChart, LineChart, FileText, Newspaper, Info,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useI18n, Lang } from "@/lib/i18n";
import type { NavMode } from "./AppLayout";

interface SidebarProps {
  navMode: NavMode;
  collapsed: boolean;
  onToggleNavMode: () => void;
  onToggleCollapsed: () => void;
}

const NAV_GROUPS = [
  {
    groupLabel: "nav.analytics",
    items: [
      { href: "/", labelKey: "nav.dashboard", icon: LayoutDashboard },
      { href: "/calendar", labelKey: "nav.calendar", icon: Calendar },
      { href: "/heatmaps", labelKey: "nav.heatmaps", icon: Grid3X3 },
    ]
  },
  {
    groupLabel: "nav.trading",
    items: [
      { href: "/trades", labelKey: "nav.trades", icon: ListOrdered },
      { href: "/behavior", labelKey: "nav.behavior", icon: BrainCircuit },
      { href: "/risk", labelKey: "nav.risk", icon: ShieldAlert },
      { href: "/pnl-breakdown", labelKey: "nav.pnlBreakdown", icon: PieChart },
      { href: "/trends", labelKey: "nav.trends", icon: LineChart },
    ]
  },
  {
    groupLabel: "nav.data",
    items: [
      { href: "/import", labelKey: "nav.import", icon: Download },
      { href: "/health", labelKey: "nav.sourceHealth", icon: Activity },
    ]
  },
  {
    groupLabel: "nav.other",
    items: [
      { href: "/reports", labelKey: "nav.reports", icon: FileText },
      { href: "/news", labelKey: "nav.news", icon: Newspaper },
      { href: "/fundamentals", labelKey: "nav.fundamentals", icon: Info },
      { href: "/settings", labelKey: "nav.settings", icon: SettingsIcon },
    ]
  }
];

const NAV_KEYS = NAV_GROUPS.flatMap(g => g.items);

const PRIMARY_NAV  = NAV_KEYS.slice(0, 3);
const SECONDARY_NAV = NAV_KEYS.slice(3);

const LANGUAGES: { code: Lang; flag: string }[] = [
  { code: "en", flag: "🇬🇧" },
  { code: "es", flag: "🇪🇸" },
  { code: "ar", flag: "🇸🇦" },
  { code: "zh", flag: "🇨🇳" },
  { code: "ru", flag: "🇷🇺" },
];

function useTheme() {
  const [theme, setThemeState] = useState<"light" | "dark">(() =>
    typeof window !== "undefined" && localStorage.getItem("theme") === "dark" ? "dark" : "light"
  );
  useEffect(() => {
    document.documentElement.classList.remove("light", "dark");
    document.documentElement.classList.add(theme);
    localStorage.setItem("theme", theme);
  }, [theme]);
  return { theme, toggle: () => setThemeState(t => t === "light" ? "dark" : "light") };
}

function LangPicker({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LANGUAGES.find(l => l.code === lang)!;

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        title={t("lang." + lang)}
        className={cn(
          "flex items-center gap-2 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors",
          compact
            ? "h-8 w-8 justify-center"
            : "px-3 py-2 w-full text-sm"
        )}
      >
        <Globe className="h-4 w-4 shrink-0" />
        {!compact && (
          <>
            <span className="flex-1 text-start">{current.flag} {t("lang." + lang)}</span>
            <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} />
          </>
        )}
      </button>
      {open && (
        <div className={cn(
          "absolute z-50 bg-popover border border-border rounded-lg shadow-lg overflow-hidden py-1 w-44",
          compact ? "top-full mt-1 end-0" : "bottom-full mb-1 start-0"
        )}>
          {LANGUAGES.map(({ code, flag }) => (
            <button
              key={code}
              onClick={() => { setLang(code); setOpen(false); }}
              className={cn(
                "flex items-center gap-2 px-3 py-2 w-full text-sm hover:bg-muted transition-colors",
                lang === code ? "text-primary font-medium" : "text-foreground"
              )}
            >
              <span>{flag}</span>
              <span>{t("lang." + code)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Live stat chips shown only in banner header ──────────────────────── */
function TodayStatChip() {
  const today = new Date().toISOString().split("T")[0];

  const { data: dayData } = useQuery({
    queryKey: ["banner-today", today],
    queryFn: () => fetch(`/api/tba/day/${today}`).then(r => r.json()),
    staleTime: 3 * 60 * 1000,
    retry: false,
  });

  const { data: behaviorData } = useQuery({
    queryKey: ["banner-behavior"],
    queryFn: () => fetch("/api/tba/behavior?period=month").then(r => r.json()),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const pnl   = dayData?.summary?.netPnl as number | undefined;
  const score = behaviorData?.overallScore as number | undefined;

  if (pnl == null && score == null) return null;

  return (
    <div className="hidden lg:flex items-center gap-1.5 me-1">
      {pnl != null && (
        <div className={cn(
          "flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border",
          pnl > 0  ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/20"
          : pnl < 0 ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
          : "bg-muted/50 text-muted-foreground border-border"
        )}>
          {pnl >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
          <span className="text-[9px] opacity-60 me-0.5">Today</span>
          {pnl >= 0 ? "+" : ""}{pnl.toFixed(0)}
        </div>
      )}
      {score != null && (
        <div className={cn(
          "flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border",
          score >= 75 ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/20"
          : score >= 50 ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
          : "bg-rose-500/10 text-rose-400 border-rose-500/20"
        )}>
          <BrainCircuit className="h-3 w-3" />
          <span className="text-[9px] opacity-60 me-0.5">Score</span>
          {score}
        </div>
      )}
    </div>
  );
}

export function Sidebar({ navMode, collapsed, onToggleNavMode, onToggleCollapsed }: SidebarProps) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t, dir } = useI18n();
  const { theme, toggle: toggleTheme } = useTheme();

  const isRTL = dir === "rtl";
  const CollapseIcon = isRTL
    ? (collapsed ? ChevronLeft : ChevronRight)
    : (collapsed ? ChevronRight : ChevronLeft);

  /* shared mobile drawer used by both modes */
  const MobileDrawer = mobileOpen ? (
    <div
      className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm md:hidden"
      onClick={() => setMobileOpen(false)}
    >
      <div
        className="fixed inset-y-0 start-0 w-3/4 max-w-xs bg-card border-e border-border p-6 flex flex-col shadow-xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-8">
          <div className="font-bold text-xl text-primary flex items-center gap-2">
            <BrainCircuit className="h-6 w-6" />
            <span>{t("appName")}</span>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)}>
            <X className="h-5 w-5" />
          </Button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.groupLabel} className="space-y-0.5 mb-4">
              <div className="px-3 py-1.5 text-[10px] font-bold text-muted-foreground/60 uppercase tracking-wider">
                {t(group.groupLabel)}
              </div>
              {group.items.map(({ href, labelKey, icon: Icon }) => (
                <Link key={href} href={href}>
                  <div
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2 rounded-md cursor-pointer text-sm mb-0.5",
                      location === href
                        ? "bg-primary/10 text-primary font-medium"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span>{t(labelKey)}</span>
                  </div>
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-auto pt-4 border-t border-border space-y-0.5">
          <LangPicker />
          <button
            onClick={toggleTheme}
            className="flex items-center gap-3 px-3 py-2 rounded-md w-full text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            <span>{theme === "light" ? t("common.darkMode") : t("common.lightMode")}</span>
          </button>
        </div>
      </div>
    </div>
  ) : null;

  /* ── BANNER MODE — a full app-bar, different from the sidebar ─────────── */
  if (navMode === "banner") {
    return (
      <>
        {/* Mobile */}
        <header className="md:hidden sticky top-0 z-40 bg-card border-b border-border px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-primary">
            <BrainCircuit className="h-5 w-5" />
            <span className="text-sm">{t("appName")}</span>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)}>
            <Menu className="h-5 w-5" />
          </Button>
        </header>

        {/* Desktop banner — structured completely differently from the sidebar */}
        <header className="hidden md:block sticky top-0 z-40 bg-card/95 backdrop-blur-sm border-b border-border shadow-sm">
          <div className="flex items-stretch h-14 px-5 gap-2">

            {/* Left: brand */}
            <div className="flex items-center gap-2 font-bold text-primary pe-4 border-e border-border/50 me-1 shrink-0">
              <BrainCircuit className="h-5 w-5" />
              <span className="text-sm tracking-tight">{t("appName")}</span>
            </div>

            {/* PRIMARY nav — full tabs with underline active indicator */}
            <nav className="flex items-stretch">
              {PRIMARY_NAV.map(({ href, labelKey, icon: Icon }) => {
                const active = location === href;
                return (
                  <Link key={href} href={href}>
                    <div className={cn(
                      "flex items-center gap-2 px-4 h-full text-sm font-medium cursor-pointer transition-all border-b-2",
                      active
                        ? "border-primary text-primary"
                        : "border-transparent text-muted-foreground hover:text-foreground hover:border-border/60"
                    )}>
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{t(labelKey)}</span>
                    </div>
                  </Link>
                );
              })}
            </nav>

            {/* Vertical divider */}
            <div className="w-px bg-border/50 my-3 shrink-0 mx-1" />

            {/* SECONDARY nav — compact icon buttons with tooltips */}
            <nav className="flex items-center gap-0.5">
              {SECONDARY_NAV.map(({ href, labelKey, icon: Icon }) => {
                const active = location === href;
                return (
                  <Link key={href} href={href}>
                    <div
                      title={t(labelKey)}
                      className={cn(
                        "flex items-center justify-center h-8 w-8 rounded-md transition-colors cursor-pointer",
                        active
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                  </Link>
                );
              })}
            </nav>

            {/* Spacer */}
            <div className="flex-1" />

            {/* Right cluster — live stats only in banner + controls */}
            <div className="flex items-center gap-1 ps-3 border-s border-border/50">
              {/* Live today P&L + behavior score chips — unique to banner */}
              <TodayStatChip />

              {/* Lang picker */}
              <LangPicker compact />

              {/* Theme */}
              <button
                onClick={toggleTheme}
                title={theme === "light" ? t("common.darkMode") : t("common.lightMode")}
                className="flex items-center justify-center h-8 w-8 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>

              {/* Switch to sidebar */}
              <button
                onClick={onToggleNavMode}
                title={t("nav.sidebarMode")}
                className="flex items-center justify-center h-8 w-8 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <PanelLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {MobileDrawer}
      </>
    );
  }

  /* ── SIDEBAR MODE ─────────────────────────────────────────────────────── */
  return (
    <>
      {/* Mobile header */}
      <div className="md:hidden sticky top-0 z-40 px-4 h-14 flex items-center justify-between border-b border-border bg-card">
        <div className="font-bold text-primary flex items-center gap-2">
          <BrainCircuit className="h-5 w-5" />
          <span className="text-sm">{t("appName")}</span>
        </div>
        <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)}>
          <Menu className="h-5 w-5" />
        </Button>
      </div>

      {MobileDrawer}

      {/* Desktop sidebar */}
      <aside className={cn(
        "hidden md:flex flex-col border-e border-border bg-card h-screen sticky top-0 transition-all duration-200 overflow-hidden",
        collapsed ? "w-16" : "w-60"
      )}>
        {/* Logo row + collapse toggle */}
        <div className={cn(
          "flex items-center border-b border-border h-14 px-3 shrink-0",
          collapsed ? "justify-center" : "justify-between"
        )}>
          {!collapsed && (
            <div className="flex items-center gap-2 font-bold text-primary min-w-0">
              <BrainCircuit className="h-5 w-5 shrink-0" />
              <span className="truncate text-sm">{t("appName")}</span>
            </div>
          )}
          {collapsed && <BrainCircuit className="h-5 w-5 text-primary" />}
          <Button
            variant="ghost" size="icon"
            onClick={onToggleCollapsed}
            title={collapsed ? t("nav.expand") : t("nav.collapse")}
            className={cn("h-7 w-7 shrink-0", collapsed && "mt-0")}
          >
            <CollapseIcon className="h-4 w-4" />
          </Button>
        </div>

        {/* Nav links */}
        <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.groupLabel} className="space-y-1 mb-4 last:mb-0">
              {!collapsed && (
                <div className="px-3 py-1 text-[10px] font-bold text-muted-foreground/60 uppercase tracking-wider">
                  {t(group.groupLabel)}
                </div>
              )}
              {group.items.map(({ href, labelKey, icon: Icon }) => (
                <Link key={href} href={href}>
                  <div
                    title={collapsed ? t(labelKey) : undefined}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2 rounded-md transition-colors cursor-pointer mb-0.5 text-sm",
                      collapsed && "justify-center px-2",
                      location === href
                        ? "bg-primary/10 text-primary font-medium"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    {!collapsed && <span>{t(labelKey)}</span>}
                  </div>
                </Link>
              ))}
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="border-t border-border p-2 space-y-0.5 shrink-0">
          <LangPicker compact={collapsed} />

          <button
            onClick={toggleTheme}
            title={collapsed ? (theme === "light" ? t("common.darkMode") : t("common.lightMode")) : undefined}
            className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-md w-full text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors",
              collapsed && "justify-center px-2"
            )}
          >
            {theme === "light" ? <Moon className="h-4 w-4 shrink-0" /> : <Sun className="h-4 w-4 shrink-0" />}
            {!collapsed && <span>{theme === "light" ? t("common.darkMode") : t("common.lightMode")}</span>}
          </button>

          <button
            onClick={onToggleNavMode}
            title={collapsed ? t("nav.bannerMode") : undefined}
            className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-md w-full text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors",
              collapsed && "justify-center px-2"
            )}
          >
            <LayoutTemplate className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{t("nav.bannerMode")}</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
