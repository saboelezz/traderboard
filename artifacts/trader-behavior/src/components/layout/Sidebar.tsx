import { useEffect, useState, useRef } from "react";
import { Link, useLocation } from "wouter";
import {
  LayoutDashboard, ListOrdered, BrainCircuit, Download,
  Activity, Settings as SettingsIcon, Moon, Sun, Menu, X,
  ChevronLeft, ChevronRight, PanelLeft, LayoutTemplate, Globe,
  ChevronDown,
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

const NAV_KEYS = [
  { href: "/",         labelKey: "nav.dashboard",    icon: LayoutDashboard },
  { href: "/trades",   labelKey: "nav.trades",       icon: ListOrdered },
  { href: "/behavior", labelKey: "nav.behavior",     icon: BrainCircuit },
  { href: "/import",   labelKey: "nav.import",       icon: Download },
  { href: "/health",   labelKey: "nav.sourceHealth", icon: Activity },
  { href: "/settings", labelKey: "nav.settings",     icon: SettingsIcon },
] as const;

const LANGUAGES: { code: Lang; flag: string }[] = [
  { code: "en", flag: "🇬🇧" },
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

function LangPicker({ collapsed }: { collapsed?: boolean }) {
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
        className="flex items-center gap-2 px-3 py-2 rounded-md w-full text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        title={t("lang." + lang)}
      >
        <Globe className="h-4 w-4 shrink-0" />
        {!collapsed && (
          <>
            <span className="flex-1 text-start">{current.flag} {t("lang." + lang)}</span>
            <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} />
          </>
        )}
      </button>
      {open && (
        <div className="absolute bottom-full mb-1 start-0 w-44 bg-popover border border-border rounded-lg shadow-lg z-50 overflow-hidden py-1">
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

export function Sidebar({ navMode, collapsed, onToggleNavMode, onToggleCollapsed }: SidebarProps) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t, dir } = useI18n();
  const { theme, toggle: toggleTheme } = useTheme();

  const isRTL = dir === "rtl";
  const CollapseIcon = isRTL
    ? (collapsed ? ChevronLeft : ChevronRight)
    : (collapsed ? ChevronRight : ChevronLeft);

  function NavLink({ href, labelKey, icon: Icon }: typeof NAV_KEYS[number]) {
    const isActive = location === href;
    return (
      <Link href={href}>
        <div
          onClick={() => setMobileOpen(false)}
          title={collapsed ? t(labelKey) : undefined}
          className={cn(
            "flex items-center gap-3 px-3 py-2 rounded-md transition-colors cursor-pointer mb-0.5",
            collapsed && "justify-center px-2",
            isActive
              ? "bg-primary/10 text-primary font-medium"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          <Icon className="h-5 w-5 shrink-0" />
          {!collapsed && <span className="text-sm">{t(labelKey)}</span>}
        </div>
      </Link>
    );
  }

  /* ── BANNER MODE ──────────────────────────────────────────────────────── */
  if (navMode === "banner") {
    return (
      <>
        {/* Mobile banner header */}
        <header className="md:hidden sticky top-0 z-40 bg-card border-b border-border px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-primary">
            <BrainCircuit className="h-5 w-5" />
            <span className="text-sm">{t("appName")}</span>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)}>
            <Menu className="h-5 w-5" />
          </Button>
        </header>

        {/* Desktop banner */}
        <header className="hidden md:flex sticky top-0 z-40 bg-card border-b border-border px-6 h-14 items-center gap-4">
          <div className="flex items-center gap-2 font-bold text-primary me-4">
            <BrainCircuit className="h-5 w-5" />
            <span>{t("appName")}</span>
          </div>
          <nav className="flex items-center gap-1 flex-1">
            {NAV_KEYS.map(item => {
              const isActive = location === item.href;
              return (
                <Link key={item.href} href={item.href}>
                  <div className={cn(
                    "flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors cursor-pointer",
                    isActive
                      ? "bg-primary/10 text-primary font-medium"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}>
                    <item.icon className="h-4 w-4" />
                    <span>{t(item.labelKey)}</span>
                  </div>
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-1 ms-auto">
            <LangPicker collapsed />
            <Button
              variant="ghost" size="icon"
              onClick={toggleTheme}
              title={theme === "light" ? t("common.darkMode") : t("common.lightMode")}
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost" size="icon"
              onClick={onToggleNavMode}
              title={t("nav.sidebarMode")}
            >
              <PanelLeft className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm md:hidden" onClick={() => setMobileOpen(false)}>
            <div className="fixed inset-y-0 start-0 w-3/4 max-w-xs bg-card border-e border-border p-6 flex flex-col shadow-xl" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-8">
                <div className="font-bold text-xl text-primary flex items-center gap-2">
                  <BrainCircuit className="h-6 w-6" />
                  <span>{t("appName")}</span>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)}>
                  <X className="h-5 w-5" />
                </Button>
              </div>
              <nav className="flex-1 space-y-1">
                {NAV_KEYS.map(item => <NavLink key={item.href} {...item} />)}
              </nav>
              <div className="mt-auto pt-4 border-t border-border space-y-1">
                <LangPicker />
                <Button variant="ghost" className="w-full justify-start gap-3" onClick={toggleTheme}>
                  {theme === "light" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                  <span>{theme === "light" ? t("common.darkMode") : t("common.lightMode")}</span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  /* ── SIDEBAR MODE ─────────────────────────────────────────────────────── */
  return (
    <>
      {/* Mobile header */}
      <div className="md:hidden sticky top-0 z-40 p-4 flex items-center justify-between border-b border-border bg-card">
        <div className="font-bold text-primary flex items-center gap-2">
          <BrainCircuit className="h-5 w-5" />
          <span className="text-sm">{t("appName")}</span>
        </div>
        <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)}>
          <Menu className="h-5 w-5" />
        </Button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm md:hidden" onClick={() => setMobileOpen(false)}>
          <div className="fixed inset-y-0 start-0 w-3/4 max-w-xs bg-card border-e border-border p-6 flex flex-col shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-8">
              <div className="font-bold text-xl text-primary flex items-center gap-2">
                <BrainCircuit className="h-6 w-6" />
                <span>{t("appName")}</span>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)}>
                <X className="h-5 w-5" />
              </Button>
            </div>
            <nav className="flex-1 space-y-1">
              {NAV_KEYS.map(item => <NavLink key={item.href} {...item} />)}
            </nav>
            <div className="mt-auto pt-4 border-t border-border space-y-1">
              <LangPicker />
              <Button variant="ghost" className="w-full justify-start gap-3" onClick={toggleTheme}>
                {theme === "light" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                <span>{theme === "light" ? t("common.darkMode") : t("common.lightMode")}</span>
              </Button>
            </div>
          </div>
        </div>
      )}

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
          {NAV_KEYS.map(item => <NavLink key={item.href} {...item} />)}
        </nav>

        {/* Footer */}
        <div className="border-t border-border p-2 space-y-0.5 shrink-0">
          <LangPicker collapsed={collapsed} />

          <button
            onClick={toggleTheme}
            title={theme === "light" ? t("common.darkMode") : t("common.lightMode")}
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
            title={t("nav.bannerMode")}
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
