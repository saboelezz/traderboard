import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { 
  LayoutDashboard, 
  CalendarDays, 
  ListOrdered, 
  BrainCircuit, 
  Download, 
  Activity, 
  Settings as SettingsIcon,
  Moon,
  Sun,
  Menu,
  X
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/trades", label: "Trades", icon: ListOrdered },
  { href: "/behavior", label: "Behavior", icon: BrainCircuit },
  { href: "/import", label: "Import", icon: Download },
  { href: "/health", label: "Source Health", icon: Activity },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

export function Sidebar() {
  const [location] = useLocation();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("theme") === "dark" ? "dark" : "light";
    }
    return "light";
  });

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  const toggleTheme = () => setTheme(t => t === "light" ? "dark" : "light");

  const NavLinks = () => (
    <>
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href}>
          <div
            className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-md transition-colors cursor-pointer mb-1",
              location === href 
                ? "bg-primary/10 text-primary font-medium" 
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
            data-testid={`nav-link-${label.toLowerCase().replace(" ", "-")}`}
            onClick={() => setIsMobileOpen(false)}
          >
            <Icon className="h-5 w-5" />
            <span>{label}</span>
          </div>
        </Link>
      ))}
    </>
  );

  return (
    <>
      <div className="md:hidden p-4 flex items-center justify-between border-b border-border bg-card">
        <div className="font-bold text-lg text-primary flex items-center gap-2">
          <BrainCircuit className="h-6 w-6" />
          <span>TBA</span>
        </div>
        <Button variant="ghost" size="icon" onClick={() => setIsMobileOpen(true)}>
          <Menu className="h-6 w-6" />
        </Button>
      </div>

      {isMobileOpen && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm md:hidden">
          <div className="fixed inset-y-0 left-0 w-3/4 max-w-sm bg-card border-r border-border p-6 shadow-lg flex flex-col">
            <div className="flex items-center justify-between mb-8">
              <div className="font-bold text-xl text-primary flex items-center gap-2">
                <BrainCircuit className="h-6 w-6" />
                <span>TBA</span>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setIsMobileOpen(false)}>
                <X className="h-6 w-6" />
              </Button>
            </div>
            <nav className="flex-1">
              <NavLinks />
            </nav>
            <div className="mt-auto border-t border-border pt-4">
              <Button 
                variant="ghost" 
                className="w-full justify-start gap-3" 
                onClick={toggleTheme}
                data-testid="btn-theme-toggle-mobile"
              >
                {theme === "light" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                <span>{theme === "light" ? "Dark Mode" : "Light Mode"}</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="hidden md:flex flex-col w-64 border-r border-border bg-card h-screen sticky top-0 p-4">
        <div className="font-bold text-xl text-primary flex items-center gap-2 mb-8 px-2">
          <BrainCircuit className="h-6 w-6" />
          <span>Trader Behavior</span>
        </div>
        <nav className="flex-1">
          <NavLinks />
        </nav>
        <div className="mt-auto border-t border-border pt-4">
          <Button 
            variant="ghost" 
            className="w-full justify-start gap-3 text-muted-foreground hover:text-foreground" 
            onClick={toggleTheme}
            data-testid="btn-theme-toggle"
          >
            {theme === "light" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            <span>{theme === "light" ? "Dark Mode" : "Light Mode"}</span>
          </Button>
        </div>
      </div>
    </>
  );
}
