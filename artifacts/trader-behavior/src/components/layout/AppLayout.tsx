import { ReactNode, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { Sidebar } from "./Sidebar";

export type NavMode = "sidebar" | "banner";

function getStoredNavMode(): NavMode {
  return (localStorage.getItem("tb_nav_mode") as NavMode) === "banner" ? "banner" : "sidebar";
}

export function AppLayout({ children }: { children: ReactNode }) {
  const { dir } = useI18n();
  const [navMode, setNavMode] = useState<NavMode>(getStoredNavMode);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("tb_nav_collapsed") === "true");

  const toggleNavMode = () => {
    const next: NavMode = navMode === "sidebar" ? "banner" : "sidebar";
    setNavMode(next);
    localStorage.setItem("tb_nav_mode", next);
  };

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem("tb_nav_collapsed", String(next));
  };

  const isBanner = navMode === "banner";

  return (
    <div
      dir={dir}
      className={`flex min-h-[100dvh] bg-background text-foreground ${
        isBanner ? "flex-col" : dir === "rtl" ? "flex-row-reverse" : "flex-row"
      }`}
    >
      <Sidebar
        navMode={navMode}
        collapsed={collapsed}
        onToggleNavMode={toggleNavMode}
        onToggleCollapsed={toggleCollapsed}
      />
      <main className="flex-1 min-w-0 overflow-x-hidden p-4 md:p-8">
        <div className="mx-auto max-w-6xl w-full h-full">
          {children}
        </div>
      </main>
    </div>
  );
}
