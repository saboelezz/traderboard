import { BrainCircuit, Compass, LibraryBig } from "lucide-react";
import { PageTabs } from "@/components/Panel";
import { useI18n } from "@/lib/i18n";
import { say } from "@/lib/say";

/** The habits, the strategies, and the library behind both. Visitors (`open`) have no results of their own, and read about the habits (pages/Habits.tsx). */
export const ResearchTabs = ({ open }: { open?: boolean }) => (
  <PageTabs label={useI18n().t("nav.research")} tabs={[{ href: open ? "/habits" : "/research", icon: BrainCircuit, name: say("Habits") }, { href: "/strategy-guide", icon: Compass, name: say("Strategies") }, { href: "/library", icon: LibraryBig, name: say("Library") }]} />
);
