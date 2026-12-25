import { Activity, Database, Download } from "lucide-react";
import { PageHead, PageTabs } from "@/components/Panel";
import { useI18n } from "@/lib/i18n";

/** The head of My Data: bringing trades in, and whether they are complete. */
export function MyDataHead({ question }: { question: string }) {
  const { t } = useI18n(), title = t("nav.myData");
  return (
    <div className="space-y-4">
      <PageHead icon={Database} title={title} question={question} />
      <PageTabs label={title} tabs={[{ href: "/import", icon: Download, name: t("nav.import") }, { href: "/health", icon: Activity, name: t("nav.sourceHealth") }]} />
    </div>
  );
}
