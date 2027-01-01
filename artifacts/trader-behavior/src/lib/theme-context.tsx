import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

/** The two themes, light and dark (colours in index.css). */
export type Theme = "light" | "dark";
/** What the reader chose. "auto" goes with the device, also while the site is open, and is where a new visitor starts. */
export type ThemeChoice = Theme | "auto";
/** Gains and losses in green and red, or in blue and orange for eyes that can't tell green from red. */
export type Gains = "green" | "blue";

interface Colours { choice: ThemeChoice; gains: Gains; night: boolean }
interface ThemeContextValue { theme: Theme; choice: ThemeChoice; setChoice: (c: ThemeChoice) => void; gains: Gains; setGains: (g: Gains) => void }
const ThemeContext = createContext<ThemeContextValue>({ theme: "light", choice: "auto", setChoice: () => {}, gains: "green", setGains: () => {} });

// Both choices are kept in this browser.
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; /* private mode */ } };
const keep = (key: string, value: string | null) => { try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch { /* private mode */ } };
const device = window.matchMedia("(prefers-color-scheme: dark)");
const themeOf = (c: Colours): Theme => (c.choice !== "auto" ? c.choice : c.night ? "dark" : "light");

function show(c: Colours) {
  const page = document.documentElement, theme = themeOf(c);
  page.classList.toggle("dark", theme === "dark");
  page.classList.toggle("light", theme === "light");
  page.dataset.gains = c.gains;
  // The bar of a phone's browser takes the colour of the menu under it (--sidebar).
  document.querySelector("meta[name=theme-color]")?.setAttribute("content", theme === "dark" ? "#070C15" : "#0F1C37");
}

function start(): Colours {
  const had = read("theme");
  // Anything old that is gone, such as the "soft" mode, becomes light.
  const c: Colours = { choice: had == null ? "auto" : had === "dark" ? "dark" : "light", gains: read("tb_gains") === "blue" ? "blue" : "green", night: device.matches };
  show(c); // before the first paint, so the page never flashes the other theme
  return c;
}

/** One look melts into the other, unless the reader has asked for less movement. */
function melt(change: () => void) {
  if (!("startViewTransition" in document) || document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  // A quick second choice cuts the first one short, which is fine.
  document.startViewTransition(() => flushSync(change)).ready.catch(() => {});
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [colours, setColours] = useState(start);
  const change = (part: Partial<Colours>) => melt(() => setColours(c => ({ ...c, ...part })));

  useLayoutEffect(() => show(colours), [colours]);
  useEffect(() => {
    const follow = () => melt(() => setColours(c => ({ ...c, night: device.matches })));
    device.addEventListener("change", follow);
    return () => device.removeEventListener("change", follow);
  }, []);

  return (
    <ThemeContext.Provider value={{
      theme: themeOf(colours),
      choice: colours.choice, setChoice: choice => { keep("theme", choice === "auto" ? null : choice); change({ choice }); },
      gains: colours.gains, setGains: gains => { keep("tb_gains", gains === "green" ? null : gains); change({ gains }); },
    }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
