import { Link, useLocation } from "wouter";
import { useSettings } from "@/lib/settings-context";
import { useGetExchangeStatus } from "@workspace/api-client-react";
import {
  LayoutDashboard, ArrowLeftRight, Layers, BarChart3, Lightbulb,
  Upload, Activity, Settings, Menu, X, Eye, EyeOff,
  Shield, FlaskConical, Cpu, Sparkles,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

function NavItem({ href, icon: Icon, label, badge, statusDot, onClick, active }: {
  href: string; icon: React.ElementType; label: string; badge?: string;
  statusDot?: string; onClick?: () => void; active: boolean;
}) {
  return (
    <Link href={href}>
      <button
        data-testid={`nav-${href.replace("/", "") || "home"}`}
        onClick={onClick}
        className={cn(
          "w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-all text-start",
          active ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground"
        )}
      >
        <Icon className="w-4 h-4 flex-shrink-0" />
        <span className="flex-1 truncate">{label}</span>
        {badge && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/15 text-primary font-bold leading-none flex-shrink-0">{badge}</span>}
        {statusDot && <span className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", statusDot)} />}
      </button>
    </Link>
  );
}

function NavGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-2 py-1.5">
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

  const close = () => setMobileOpen(false);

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

      <div className="flex-1 overflow-y-auto pb-2">
        <NavGroup title={t.nav.dashboard}>
          <NavItem href="/"        icon={LayoutDashboard} label={t.nav.dashboard}  active={isActive("/")}         onClick={close} />
          <NavItem href="/trades"  icon={ArrowLeftRight}  label={t.nav.trades}     active={isActive("/trades")}   onClick={close} />
          <NavItem href="/positions" icon={Layers}        label={t.nav.positions}  active={isActive("/positions")} onClick={close} />
          <NavItem href="/analytics" icon={BarChart3}     label={t.nav.analytics}  active={isActive("/analytics")} onClick={close} />
        </NavGroup>

        <div className="border-t border-sidebar-border my-1" />

        <NavGroup title="Tools">
          <NavItem href="/risk"     icon={Shield}        label={t.nav.risk}      active={isActive("/risk")}     onClick={close} />
          <NavItem href="/backtest" icon={FlaskConical}  label={t.nav.backtest}  active={isActive("/backtest")} onClick={close} badge="Pro" />
          <NavItem href="/insights" icon={Lightbulb}     label={t.nav.insights}  active={isActive("/insights")} onClick={close} />
          <NavItem href="/import"   icon={Upload}        label={t.nav.import}    active={isActive("/import")}   onClick={close} />
        </NavGroup>

        <div className="border-t border-sidebar-border my-1" />

        <NavGroup title="System">
          <NavItem href="/api-status"  icon={Activity}  label={t.nav.apiStatus}    active={isActive("/api-status")}  onClick={close} statusDot={statusDot} />
          <NavItem href="/diagnostics" icon={Cpu}       label={t.nav.diagnostics}  active={isActive("/diagnostics")} onClick={close} />
          <NavItem href="/plans"       icon={Sparkles}  label={t.nav.plans}        active={isActive("/plans")}       onClick={close} />
          <NavItem href="/settings"    icon={Settings}  label={t.nav.settings}     active={isActive("/settings")}    onClick={close} />
        </NavGroup>
      </div>

      {/* Footer */}
      <div className="px-2 py-3 border-t border-sidebar-border flex-shrink-0 space-y-0.5">
        <button
          data-testid="toggle-privacy"
          onClick={() => setPrivacyMode(!privacyMode)}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-accent hover:text-foreground transition-all"
        >
          {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          <span className="truncate">{t.settings.privacy}</span>
        </button>
        <div className="px-3 py-1.5 flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Plan</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-semibold">Lite</span>
        </div>
      </div>
    </nav>
  );

  return (
    <div className={cn("flex h-screen bg-background text-foreground", isRTL && "font-sans")}>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-52 flex-col bg-sidebar border-e border-sidebar-border flex-shrink-0">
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
        <button onClick={() => setMobileOpen(!mobileOpen)} className="text-muted-foreground p-1">
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-30 bg-background/80 backdrop-blur-sm" onClick={close}>
          <aside
            className={cn(
              "absolute top-0 bottom-0 w-60 bg-sidebar",
              isRTL ? "border-s border-border right-0" : "border-e border-border left-0"
            )}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-14 h-full"><SidebarContent /></div>
          </aside>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 overflow-y-auto pt-14 md:pt-0">
        <div className="p-4 md:p-6 max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
