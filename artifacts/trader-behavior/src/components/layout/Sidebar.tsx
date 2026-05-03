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
const PRIMARY_NAV   = NAV_KEYS.slice(0, 3);
const SECONDARY_NAV = NAV_KEYS.slice(3);

const LANGUAGES: { code: Lang; flag: string }[] = [
  { code: "en", flag: "🇬🇧" },
  { code: "es", flag: "🇪🇸" },
  { code: "ar", flag: "🇸🇦" },
  { code: "zh", flag: "🇨🇳" },
  { code: "ru", flag: "🇷🇺" },
];

// ── Candlestick logo icon ─────────────────────────────────────────────────────

function TraderBoardIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="32" height="32" rx="7" fill="#032670"/>
      <line x1="7.5" y1="7" x2="7.5" y2="23" stroke="#f87171" strokeWidth="1.5" strokeLinecap="round"/>
      <rect x="5" y="11" width="5" height="8" rx="1" fill="#f87171"/>
      <line x1="16" y1="5" x2="16" y2="22" stroke="#4ade80" strokeWidth="1.5" strokeLinecap="round"/>
      <rect x="13.5" y="8" width="5" height="9" rx="1" fill="#4ade80"/>
      <line x1="24.5" y1="8" x2="24.5" y2="25" stroke="#FEB72B" strokeWidth="1.5" strokeLinecap="round"/>
      <rect x="22" y="13" width="5" height="7" rx="1" fill="#FEB72B"/>
    </svg>
  );
}

function BrandLogo({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <TraderBoardIcon size={28} />
      {!collapsed && (
        <span className="font-bold text-sm tracking-tight truncate">
          <span className="text-sidebar-foreground">Trader</span>
          <span className="text-sidebar-primary">Board</span>
        </span>
      )}
    </div>
  );
}

// ── Theme hook ────────────────────────────────────────────────────────────────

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

// ── Language picker ───────────────────────────────────────────────────────────

function LangPicker({ compact = false, onSidebar = false }: { compact?: boolean; onSidebar?: boolean }) {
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

  const btnCls = onSidebar
    ? cn(
        "flex items-center gap-2 rounded-md transition-colors text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        compact ? "h-8 w-8 justify-center" : "px-3 py-2 w-full text-sm"
      )
    : cn(
        "flex items-center gap-2 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors",
        compact ? "h-8 w-8 justify-center" : "px-3 py-2 w-full text-sm"
      );

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(o => !o)} title={t("lang." + lang)} className={btnCls}>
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

// ── Live stat chips (banner mode only) ───────────────────────────────────────

function TodayStatChip() {
  const today = new Date().toISOString().split("T")[0];
  const { data: dayData } = useQuery({
    queryKey: ["banner-today", today],
    queryFn: () => fetch(`/api/tba/day/${today}`).then(r => r.json()),
    staleTime: 3 * 60 * 1000, retry: false,
  });
  const { data: behaviorData } = useQuery({
    queryKey: ["banner-behavior"],
    queryFn: () => fetch("/api/tba/behavior?period=month").then(r => r.json()),
    staleTime: 5 * 60 * 1000, retry: false,
  });

  const pnl   = dayData?.summary?.netPnl as number | undefined;
  const score = behaviorData?.overallScore as number | undefined;

  if (pnl == null && score == null) return null;

  return (
    <div className="hidden lg:flex items-center gap-1.5 me-1">
      {pnl != null && (
        <div className={cn(
          "flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border",
          pnl > 0  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
          : pnl < 0 ? "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20"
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
          score >= 75 ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
          : score >= 50 ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
          : "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20"
        )}>
          <BrainCircuit className="h-3 w-3" />
          <span className="text-[9px] opacity-60 me-0.5">Score</span>
          {score}
        </div>
      )}
    </div>
  );
}

// ── Sidebar nav item ──────────────────────────────────────────────────────────

function SideNavItem({ href, labelKey, icon: Icon, active, collapsed }: {
  href: string; labelKey: string; icon: React.ElementType;
  active: boolean; collapsed: boolean;
}) {
  const { t } = useI18n();
  return (
    <Link href={href}>
      <div
        title={collapsed ? t(labelKey) : undefined}
        className={cn(
          "flex items-center gap-3 px-3 py-2 rounded-md transition-colors cursor-pointer mb-0.5 text-sm relative",
          collapsed && "justify-center px-2",
          active
            ? "bg-sidebar-primary/20 text-sidebar-primary font-semibold"
            : "text-sidebar-foreground/65 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        )}
      >
        {active && !collapsed && (
          <span className="absolute start-0 top-1/2 -translate-y-1/2 w-0.5 h-4 bg-sidebar-primary rounded-full" />
        )}
        <Icon className="h-4 w-4 shrink-0" />
        {!collapsed && <span>{t(labelKey)}</span>}
      </div>
    </Link>
  );
}

// ── Main Sidebar export ───────────────────────────────────────────────────────

export function Sidebar({ navMode, collapsed, onToggleNavMode, onToggleCollapsed }: SidebarProps) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t, dir } = useI18n();
  const { theme, toggle: toggleTheme } = useTheme();

  const isRTL = dir === "rtl";
  const CollapseIcon = isRTL
    ? (collapsed ? ChevronLeft : ChevronRight)
    : (collapsed ? ChevronRight : ChevronLeft);

  const sidebarFooterBtn = cn(
    "flex items-center gap-3 px-3 py-2 rounded-md w-full text-sm transition-colors",
    "text-sidebar-foreground/65 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
  );

  /* ── Mobile drawer (navy, same as sidebar) ─────────────────────────────── */
  const MobileDrawer = mobileOpen ? (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm md:hidden"
      onClick={() => setMobileOpen(false)}
    >
      <div
        className="fixed inset-y-0 start-0 w-72 max-w-xs bg-sidebar border-e border-sidebar-border p-5 flex flex-col shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <BrandLogo />
          <button
            onClick={() => setMobileOpen(false)}
            className="h-7 w-7 flex items-center justify-center rounded-md text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.groupLabel} className="space-y-0.5 mb-4">
              <div className="px-3 py-1.5 text-[10px] font-bold text-sidebar-foreground/35 uppercase tracking-wider">
                {t(group.groupLabel)}
              </div>
              {group.items.map(({ href, labelKey, icon }) => (
                <div key={href} onClick={() => setMobileOpen(false)}>
                  <SideNavItem href={href} labelKey={labelKey} icon={icon} active={location === href} collapsed={false} />
                </div>
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-auto pt-4 border-t border-sidebar-border/50 space-y-0.5">
          <LangPicker onSidebar />
          <button onClick={toggleTheme} className={sidebarFooterBtn}>
            {theme === "light" ? <Moon className="h-4 w-4 shrink-0" /> : <Sun className="h-4 w-4 shrink-0" />}
            <span>{theme === "light" ? t("common.darkMode") : t("common.lightMode")}</span>
          </button>
        </div>
      </div>
    </div>
  ) : null;

  /* ── BANNER MODE ───────────────────────────────────────────────────────── */
  if (navMode === "banner") {
    return (
      <>
        {/* Mobile banner header */}
        <header className="md:hidden sticky top-0 z-40 bg-sidebar border-b border-sidebar-border px-4 h-14 flex items-center justify-between">
          <BrandLogo />
          <button
            onClick={() => setMobileOpen(true)}
            className="h-8 w-8 flex items-center justify-center rounded-md text-sidebar-foreground/70 hover:bg-sidebar-accent transition-colors"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        {/* Desktop banner */}
        <header className="hidden md:block sticky top-0 z-40 bg-sidebar/95 backdrop-blur-sm border-b border-sidebar-border shadow-md">
          <div className="flex items-stretch h-14 px-5 gap-2">
            <div className="flex items-center gap-2.5 pe-4 border-e border-sidebar-border/50 me-1 shrink-0">
              <BrandLogo />
            </div>

            {/* Primary nav */}
            <nav className="flex items-stretch">
              {PRIMARY_NAV.map(({ href, labelKey, icon: Icon }) => {
                const active = location === href;
                return (
                  <Link key={href} href={href}>
                    <div className={cn(
                      "flex items-center gap-2 px-4 h-full text-sm font-medium cursor-pointer transition-all border-b-2",
                      active
                        ? "border-sidebar-primary text-sidebar-primary"
                        : "border-transparent text-sidebar-foreground/60 hover:text-sidebar-foreground hover:border-sidebar-border"
                    )}>
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{t(labelKey)}</span>
                    </div>
                  </Link>
                );
              })}
            </nav>

            <div className="w-px bg-sidebar-border/50 my-3 shrink-0 mx-1" />

            {/* Secondary nav (icon buttons) */}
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
                          ? "bg-sidebar-primary/25 text-sidebar-primary"
                          : "text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                  </Link>
                );
              })}
            </nav>

            <div className="flex-1" />

            {/* Right cluster */}
            <div className="flex items-center gap-1 ps-3 border-s border-sidebar-border/50">
              <TodayStatChip />
              <LangPicker compact onSidebar />
              <button
                onClick={toggleTheme}
                title={theme === "light" ? t("common.darkMode") : t("common.lightMode")}
                className="flex items-center justify-center h-8 w-8 rounded-md text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
              >
                {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>
              <button
                onClick={onToggleNavMode}
                title={t("nav.sidebarMode")}
                className="flex items-center justify-center h-8 w-8 rounded-md text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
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

  /* ── SIDEBAR MODE ──────────────────────────────────────────────────────── */
  return (
    <>
      {/* Mobile header (navy) */}
      <div className="md:hidden sticky top-0 z-40 px-4 h-14 flex items-center justify-between border-b border-sidebar-border bg-sidebar">
        <BrandLogo />
        <button
          onClick={() => setMobileOpen(true)}
          className="h-8 w-8 flex items-center justify-center rounded-md text-sidebar-foreground/70 hover:bg-sidebar-accent transition-colors"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      {MobileDrawer}

      {/* Desktop sidebar (always navy) */}
      <aside className={cn(
        "hidden md:flex flex-col border-e border-sidebar-border bg-sidebar h-screen sticky top-0 transition-all duration-200 overflow-hidden",
        collapsed ? "w-[60px]" : "w-60"
      )}>
        {/* Logo + collapse */}
        <div className={cn(
          "flex items-center border-b border-sidebar-border/60 h-14 px-3 shrink-0",
          collapsed ? "justify-center" : "justify-between"
        )}>
          <BrandLogo collapsed={collapsed} />
          {!collapsed && (
            <button
              onClick={onToggleCollapsed}
              title={t("nav.collapse")}
              className="h-7 w-7 flex items-center justify-center rounded-md text-sidebar-foreground/50 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors shrink-0 ms-1"
            >
              <CollapseIcon className="h-3.5 w-3.5" />
            </button>
          )}
          {collapsed && (
            <button
              onClick={onToggleCollapsed}
              title={t("nav.expand")}
              className="absolute bottom-auto mt-1 h-7 w-7 flex items-center justify-center rounded-md text-sidebar-foreground/50 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
              style={{ position: "relative" }}
            >
              <CollapseIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Nav groups */}
        <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto overflow-x-hidden">
          {NAV_GROUPS.map((group) => (
            <div key={group.groupLabel} className="space-y-0.5 mb-3 last:mb-0">
              {!collapsed && (
                <div className="px-3 py-1 text-[10px] font-bold text-sidebar-foreground/35 uppercase tracking-wider">
                  {t(group.groupLabel)}
                </div>
              )}
              {collapsed && <div className="border-t border-sidebar-border/30 my-1.5" />}
              {group.items.map(({ href, labelKey, icon }) => (
                <SideNavItem
                  key={href}
                  href={href}
                  labelKey={labelKey}
                  icon={icon}
                  active={location === href}
                  collapsed={collapsed}
                />
              ))}
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="border-t border-sidebar-border/50 p-2 space-y-0.5 shrink-0">
          <LangPicker compact={collapsed} onSidebar />

          <button
            onClick={toggleTheme}
            title={collapsed ? (theme === "light" ? t("common.darkMode") : t("common.lightMode")) : undefined}
            className={cn(sidebarFooterBtn, collapsed && "justify-center px-2")}
          >
            {theme === "light" ? <Moon className="h-4 w-4 shrink-0" /> : <Sun className="h-4 w-4 shrink-0" />}
            {!collapsed && <span>{theme === "light" ? t("common.darkMode") : t("common.lightMode")}</span>}
          </button>

          <button
            onClick={onToggleNavMode}
            title={collapsed ? t("nav.bannerMode") : undefined}
            className={cn(sidebarFooterBtn, collapsed && "justify-center px-2")}
          >
            <LayoutTemplate className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{t("nav.bannerMode")}</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
