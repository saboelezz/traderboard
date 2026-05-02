import { Link, useLocation } from "wouter";
import { useSettings } from "@/lib/settings-context";
import { useGetExchangeStatus } from "@workspace/api-client-react";
import {
  LayoutDashboard,
  ArrowLeftRight,
  Layers,
  BarChart3,
  Lightbulb,
  Upload,
  Activity,
  Settings,
  Menu,
  X,
  Eye,
  EyeOff,
  Shield,
  FlaskConical,
  Cpu,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const NAV_MAIN = (t: ReturnType<typeof useSettings>["t"]) => [
  { href: "/", icon: LayoutDashboard, label: t.nav.dashboard },
  { href: "/trades", icon: ArrowLeftRight, label: t.nav.trades },
  { href: "/positions", icon: Layers, label: t.nav.positions },
  { href: "/analytics", icon: BarChart3, label: t.nav.analytics },
];

const NAV_TOOLS = (t: ReturnType<typeof useSettings>["t"]) => [
  { href: "/risk", icon: Shield, label: "Risk", badge: "" },
  { href: "/backtest", icon: FlaskConical, label: "Backtest", badge: "Pro" },
  { href: "/insights", icon: Lightbulb, label: t.nav.insights },
  { href: "/import", icon: Upload, label: t.nav.import },
];

const NAV_SYSTEM = (t: ReturnType<typeof useSettings>["t"]) => [
  { href: "/api-status", icon: Activity, label: t.nav.apiStatus },
  { href: "/diagnostics", icon: Cpu, label: "Diagnostics" },
  { href: "/plans", icon: Sparkles, label: "Plans & Tiers" },
  { href: "/settings", icon: Settings, label: t.nav.settings },
];

function NavItem({ href, icon: Icon, label, badge, active, statusDot, onClick }: {
  href: string; icon: React.ElementType; label: string; badge?: string;
  active: boolean; statusDot?: string; onClick?: () => void;
}) {
  return (
    <Link href={href}>
      <button
        data-testid={`nav-${href.replace("/", "") || "home"}`}
        onClick={onClick}
        className={cn(
          "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all",
          active
            ? "bg-primary/15 text-primary"
            : "text-muted-foreground hover:bg-accent hover:text-foreground"
        )}
      >
        <Icon className="w-4 h-4 flex-shrink-0" />
        <span className="flex-1 text-start">{label}</span>
        {badge && (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/15 text-primary font-semibold leading-none">
            {badge}
          </span>
        )}
        {statusDot && <span className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", statusDot)} />}
      </button>
    </Link>
  );
}

function NavSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-2 py-2">
      <div className="px-3 pb-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">{title}</div>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { t, privacyMode, setPrivacyMode, isRTL } = useSettings();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { data: statusData } = useGetExchangeStatus();

  const allOnline = statusData?.statuses.every((s) => s.status === "online");
  const anyOffline = statusData?.statuses.some((s) => s.status === "offline");
  const statusDot = anyOffline ? "bg-red-400" : allOnline ? "bg-emerald-400" : "bg-amber-400";
  const statusLabel = anyOffline ? "Some offline" : allOnline ? "All connected" : "Checking...";

  function isActive(href: string) {
    return href === "/" ? location === "/" : location.startsWith(href);
  }

  const SidebarContent = () => (
    <nav className="flex flex-col h-full overflow-y-auto">
      {/* Logo */}
      <div className="px-4 py-4 border-b border-sidebar-border flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
            <span className="text-primary-foreground font-black text-sm">CL</span>
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm text-foreground leading-tight">CryptoLedger</div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <span className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", statusDot)} />
              <span className="truncate">{statusLabel}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Nav sections */}
      <div className="flex-1 pb-2">
        <NavSection title="Portfolio">
          {NAV_MAIN(t).map(({ href, icon, label }) => (
            <NavItem key={href} href={href} icon={icon} label={label} active={isActive(href)} onClick={() => setMobileOpen(false)} />
          ))}
        </NavSection>

        <div className="border-t border-sidebar-border my-1" />

        <NavSection title="Tools">
          {NAV_TOOLS(t).map(({ href, icon, label, badge }) => (
            <NavItem key={href} href={href} icon={icon} label={label} badge={badge} active={isActive(href)} onClick={() => setMobileOpen(false)} />
          ))}
        </NavSection>

        <div className="border-t border-sidebar-border my-1" />

        <NavSection title="System">
          {NAV_SYSTEM(t).map(({ href, icon, label }) => (
            <NavItem
              key={href}
              href={href}
              icon={icon}
              label={label}
              active={isActive(href)}
              statusDot={href === "/api-status" ? statusDot : undefined}
              onClick={() => setMobileOpen(false)}
            />
          ))}
        </NavSection>
      </div>

      {/* Privacy toggle + tier badge */}
      <div className="px-2 py-3 border-t border-sidebar-border flex-shrink-0 space-y-1">
        <button
          data-testid="toggle-privacy"
          onClick={() => setPrivacyMode(!privacyMode)}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:bg-accent hover:text-foreground transition-all"
        >
          {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          <span>{t.settings.privacy}</span>
        </button>
        <div className="px-3 py-1.5 flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Current plan</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-semibold">Lite</span>
        </div>
      </div>
    </nav>
  );

  return (
    <div className={cn("flex h-screen bg-background text-foreground", isRTL && "font-sans")}>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-56 flex-col bg-sidebar border-e border-sidebar-border flex-shrink-0">
        <SidebarContent />
      </aside>

      {/* Mobile header */}
      <div className="md:hidden fixed top-0 start-0 end-0 z-40 flex items-center justify-between px-4 py-3 bg-sidebar border-b border-sidebar-border">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-md bg-primary flex items-center justify-center">
            <span className="text-primary-foreground font-bold text-xs">CL</span>
          </div>
          <span className="font-bold text-sm">CryptoLedger</span>
        </div>
        <button onClick={() => setMobileOpen(!mobileOpen)} className="text-muted-foreground">
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-30 bg-background/80 backdrop-blur-sm" onClick={() => setMobileOpen(false)}>
          <aside
            className={cn(
              "absolute top-0 bottom-0 w-64 bg-sidebar border-border",
              isRTL ? "border-s right-0" : "border-e left-0"
            )}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-14 h-full">
              <SidebarContent />
            </div>
          </aside>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 overflow-y-auto md:pt-0 pt-14">
        <div className="p-4 md:p-6 max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
