import { say } from "@/lib/say";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { useDialog } from "@/lib/use-dialog";
import { useIsAdmin } from "@/lib/use-is-admin";
import { Link, useLocation } from "wouter";
import {
  ArrowLeftRight, BrainCircuit, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Compass, Database, FileText, FlaskConical,
  Globe, GraduationCap, Layers, LayoutDashboard, LineChart, ListOrdered, LogOut, Menu, Newspaper, Receipt,
  Settings as SettingsIcon, ShieldAlert, ShieldCheck, Target, Wallet, X, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useClerk } from "@clerk/react";
import { inExample, leaveExample } from "@/lib/example";
import { Logo, LogoMark } from "@/components/Logo";
import { useView } from "@/lib/view";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

interface Item { href: string; labelKey: string; icon: LucideIcon; /** Other pages behind the same name. */ also?: string | string[] }
// Advanced: grouped by what the customer came to do. Every section stays in the menu; each page should earn its place with real substance.
// A page's title is its name here, with the same icon. Plans, Feedback and About are in the account menu (AppLayout.tsx).
const HOME: Item[] = [{ href: "/", labelKey: "nav.dashboard", icon: LayoutDashboard }];
const NAV_GROUPS: { label: string; items: Item[] }[] = [
  { label: "nav.results", items: [
    { href: "/calendar", labelKey: "nav.calendar", icon: CalendarDays },
    { href: "/statements", also: ["/income", "/cash-flow", "/expenses"], labelKey: "nav.statements", icon: Receipt },
    { href: "/trends", labelKey: "nav.trends", icon: LineChart },
    { href: "/reports", labelKey: "nav.reports", icon: FileText },
  ] },
  { label: "nav.trades", items: [
    { href: "/trades", labelKey: "nav.trades", icon: ListOrdered },
    { href: "/positions", labelKey: "nav.positions", icon: Layers },
    { href: "/strategies", labelKey: "nav.strategies", icon: Target },
  ] },
  { label: "nav.improve", items: [
    { href: "/my-strategy", labelKey: "nav.myStrategy", icon: Compass },
    { href: "/review", labelKey: "nav.review", icon: ClipboardList },
    { href: "/behavior", labelKey: "nav.behavior", icon: BrainCircuit },
    { href: "/risk", labelKey: "nav.risk", icon: ShieldAlert },
    { href: "/backtest", labelKey: "nav.backtest", icon: FlaskConical },
  ] },
  { label: "nav.money", items: [
    { href: "/assets", labelKey: "nav.assets", icon: Wallet },
    { href: "/payments", labelKey: "nav.payments", icon: ArrowLeftRight },
  ] },
  { label: "nav.market", items: [
    { href: "/news", labelKey: "nav.news", icon: Newspaper },
    { href: "/fundamentals", labelKey: "nav.fundamentals", icon: Globe },
  ] },
];
/** The short menu of Lite (lib/view.ts). Its calendar and its profit and loss are one page, and My Strategy opens from Behavior. */
const LITE: Item[] = ["/", "/calendar", "/trades", "/behavior", "/assets", "/news"].map(href => (href === "/calendar" ? { href, also: "/income", labelKey: "nav.pnl", icon: Receipt } : { ...[...HOME, ...NAV_GROUPS.flatMap(g => g.items)].find(i => i.href === href)!, ...(href === "/behavior" && { also: "/my-strategy" }) }));
// Always in view under the groups. The example account has nothing to import, so it opens on what its data covers.
const FOOT: Item[] = [
  { href: inExample ? "/health" : "/import", also: inExample ? "/import" : "/health", labelKey: "nav.myData", icon: Database },
  { href: "/research", also: ["/library", "/strategy-guide"], labelKey: "nav.research", icon: GraduationCap },
  { href: "/settings", labelKey: "nav.settings", icon: SettingsIcon },
];
const ADMIN: Item = { href: "/admin", labelKey: "nav.admin", icon: ShieldCheck };

/** The groups the customer folded, kept on this device. */
const FOLDED = "tb_nav_folded";
const readFolded = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(FOLDED) ?? "[]") as string[]); } catch { return new Set(); } };


function isActive(location: string, href: string) {
  return href === "/" ? location === "/" : location === href || location.startsWith(href + "/");
}

function NavList({ location, collapsed, closed, onToggle, onPick }: {
  location: string; collapsed: boolean; closed: Set<string>;
  onToggle: (label: string) => void; onPick?: () => void;
}) {
  const { t } = useI18n();
  if (useView() === "lite") return <Items items={LITE} location={location} collapsed={collapsed} onPick={onPick} />;
  return (
    <>
      <div className="mb-1"><Items items={HOME} location={location} collapsed={collapsed} onPick={onPick} /></div>
      {NAV_GROUPS.map(({ label, items }) => {
        const open = !closed.has(label);
        return (
          <div key={label} className="mb-1">
            {collapsed ? (
              <div className="border-t border-sidebar-border/30 my-2" />
            ) : (
              <button
                onClick={() => onToggle(label)}
                aria-expanded={open}
                className="flex items-center justify-between w-full px-3 py-1 max-md:py-2.5 text-[10px] font-bold uppercase tracking-wider text-sidebar-foreground/75 hover:text-sidebar-foreground transition-colors rounded-md"
              >
                <span>{t(label)}</span>
                <ChevronRight className={cn("h-3 w-3 transition-transform duration-200 shrink-0", open ? "rotate-90" : "rtl:rotate-180")} />
              </button>
            )}
            {(collapsed || open) && <Items items={items} location={location} collapsed={collapsed} onPick={onPick} />}
          </div>
        );
      })}
    </>
  );
}

const Items = ({ items, location, collapsed, onPick }: { items: Item[]; location: string; collapsed: boolean; onPick?: () => void }) => items.map(({ href, also, labelKey, icon }) => (
  <div key={href} onClick={onPick}>
    <SideNavItem href={href} labelKey={labelKey} icon={icon} active={isActive(location, href) || [also ?? []].flat().some(a => isActive(location, a))} collapsed={collapsed} />
  </div>
));

/** What stays at the foot of the menu. Admin is shown only to admins; the server checks too. */
function Foot(props: { location: string; collapsed: boolean; onPick?: () => void }) {
  const foot = useView() === "lite" ? FOOT.filter(i => i.href !== "/research") : FOOT;
  return <Items items={useIsAdmin() ? [ADMIN, ...foot] : foot} {...props} />;
}

function BrandLogo({ collapsed = false }: { collapsed?: boolean }) {
  return collapsed ? <LogoMark size={28} /> : <Logo size={28} className="text-sidebar-foreground" />;
}

// ── Sidebar nav item ──────────────────────────────────────────────────────────

function SideNavItem({ href, labelKey, icon: Icon, active, collapsed }: {
  href: string; labelKey: string; icon: React.ElementType;
  active: boolean; collapsed: boolean;
}) {
  const { t } = useI18n();
  return (
    <Link href={href} aria-current={active ? "page" : undefined} aria-label={collapsed ? t(labelKey) : undefined}>
      <div
        title={collapsed ? t(labelKey) : undefined}
        className={cn(
          "flex items-center gap-3 px-3 py-1.5 max-md:py-2.5 rounded-md transition-colors cursor-pointer mb-px text-sm relative",
          collapsed && "justify-center px-2",
          active
            ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
            : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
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

// ── Phone: the most used pages at the bottom of the screen, the full menu one tap away ──

const PHONE_TABS = [
  { href: "/",         labelKey: "nav.tabHome",     icon: LayoutDashboard },
  { href: "/calendar", labelKey: "nav.tabCalendar", icon: CalendarDays },
  { href: "/trades",   labelKey: "nav.tabTrades",   icon: ListOrdered },
  { href: "/behavior", labelKey: "nav.tabBehavior", icon: BrainCircuit },
];

function PhoneTabs({ location, onMenu }: { location: string; onMenu: () => void }) {
  const { t } = useI18n();
  const item = "flex flex-col items-center justify-center gap-0.5 min-w-0 h-14 text-[11px] font-medium";
  return (
    <nav aria-label={t("nav.tabMenu")} className="md:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-sidebar-border bg-sidebar pb-[env(safe-area-inset-bottom)]">
      {PHONE_TABS.map(({ href, labelKey, icon: Icon }) => {
        const on = isActive(location, href);
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined}
            className={cn(item, on ? "text-sidebar-primary" : "text-sidebar-foreground/75")}>
            <Icon className="h-5 w-5" /><span className="max-w-full truncate px-0.5">{t(labelKey)}</span>
          </Link>
        );
      })}
      <button type="button" onClick={onMenu} className={cn(item, "text-sidebar-foreground/75")}>
        <Menu className="h-5 w-5" /><span className="max-w-full truncate px-0.5">{t("nav.tabMenu")}</span>
      </button>
    </nav>
  );
}

/** The box of the full menu on a phone, over the page. */
function Drawer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm md:hidden" onClick={onClose}>
      <div {...useDialog(onClose)} aria-label={t("nav.tabMenu")} onClick={e => e.stopPropagation()}
        className="fixed inset-y-0 start-0 w-72 max-w-[85vw] bg-sidebar border-e border-sidebar-border p-5 pt-[calc(.5rem+env(safe-area-inset-top))] pb-[calc(.5rem+env(safe-area-inset-bottom))] flex flex-col shadow-2xl outline-none">
        {children}
      </div>
    </div>
  );
}

// ── Main Sidebar export ───────────────────────────────────────────────────────

export function Sidebar({ collapsed, onToggleCollapsed }: SidebarProps) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [closed, setClosed] = useState(readFolded);
  const toggleGroup = (label: string) => setClosed(prev => {
    const next = new Set(prev);
    if (next.has(label)) next.delete(label); else next.add(label);
    try { localStorage.setItem(FOLDED, JSON.stringify([...next])); } catch { /* private mode */ }
    return next;
  });
  const { t, dir } = useI18n();
  const clerk = useClerk();
  const signOut = () => (inExample ? leaveExample() : void clerk.signOut());
  const signOutLabel = inExample ? say("Leave the example") : t("nav.signOut");

  const isRTL = dir === "rtl";
  const CollapseIcon = isRTL
    ? (collapsed ? ChevronLeft : ChevronRight)
    : (collapsed ? ChevronRight : ChevronLeft);

  /* ── Mobile drawer (navy, same as sidebar) ─────────────────────────────── */
  const MobileDrawer = mobileOpen ? (
    <Drawer onClose={() => setMobileOpen(false)}>
        <div className="flex items-center justify-between mb-2">
          <BrandLogo />
          <button
            onClick={() => setMobileOpen(false)}
            aria-label={say("Close")}
            className="h-10 w-10 flex items-center justify-center rounded-md text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto overscroll-contain">
          <NavList location={location} collapsed={false} closed={closed} onToggle={toggleGroup} onPick={() => setMobileOpen(false)} />
        </nav>
        <div className="mt-auto pt-2 border-t border-sidebar-border/50 space-y-0.5">
          <Foot location={location} collapsed={false} onPick={() => setMobileOpen(false)} />
          <button
            onClick={() => signOut()}
            className="flex items-center gap-3 w-full px-3 py-2.5 rounded-md text-sm text-[#F2A09A] hover:bg-rose-500/10 transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>{signOutLabel}</span>
          </button>
        </div>
    </Drawer>
  ) : null;

  /* ── SIDEBAR MODE ──────────────────────────────────────────────────────── */
  return (
    <>
      {/* Mobile header (navy) */}
      <div className="md:hidden sticky top-0 z-40 px-4 h-[calc(3.5rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] flex items-center justify-between border-b border-sidebar-border bg-sidebar">
        <BrandLogo />
        <button
          onClick={() => setMobileOpen(true)}
          aria-label={t("nav.tabMenu")} className="h-10 w-10 flex items-center justify-center rounded-md text-sidebar-foreground/70 hover:bg-sidebar-accent transition-colors"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      <PhoneTabs location={location} onMenu={() => setMobileOpen(true)} />
      {MobileDrawer}

      {/* Desktop sidebar (always navy) */}
      <aside className={cn(
        "hidden md:flex flex-col border-e border-sidebar-border bg-sidebar h-screen sticky top-0 transition-all duration-200 overflow-hidden",
        collapsed ? "w-[60px]" : "w-60 min-w-[224px]"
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
        <nav aria-label={t("nav.tabMenu")} className="flex-1 px-2 pb-1 pt-3 overflow-y-auto overflow-x-hidden">
          <NavList location={location} collapsed={collapsed} closed={closed} onToggle={toggleGroup} />
        </nav>

        {/* Footer */}
        <div className="border-t border-sidebar-border/50 p-2 space-y-0.5 shrink-0">
          <Foot location={location} collapsed={collapsed} />
        </div>
      </aside>
    </>
  );
}
