import { useEffect, type ReactNode } from "react";
import { useLocation } from "wouter";
import { CalendarDays, Receipt } from "lucide-react";
import { PageHead, PageTabs } from "@/components/Panel";
import { useI18n } from "@/lib/i18n";

/**
 * The head of Profit & Loss: the same money as a statement and as a calendar. `children` is what this look can be set to.
 * The look used last is kept on this device, and the menu opens it again (`last` in layout/Sidebar.tsx).
 */
export function ProfitLossHead({ question, children }: { question: string; children?: ReactNode }) {
  const { t } = useI18n(), title = t("nav.pnl"), [here] = useLocation();
  useEffect(() => { try { localStorage.setItem("tb_pnl_page", here); } catch { /* private mode */ } }, [here]);
  return (
    <div className="space-y-4">
      <PageHead icon={Receipt} title={title} question={question} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <PageTabs label={title} tabs={[{ href: "/income", icon: Receipt, name: t("nav.incomeStatement") }, { href: "/calendar", icon: CalendarDays, name: t("nav.calendar") }]} />
        {children}
      </div>
    </div>
  );
}
