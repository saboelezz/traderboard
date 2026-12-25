import { createContext, useContext, useState, useEffect, ReactNode } from "react";

/** The two themes, light and dark (colours in index.css). The choice is kept in this browser. */
export type Theme = "light" | "dark";

interface ThemeContextValue {
  theme: Theme;
  /** The sun/moon button in the top bar. */
  toggle: () => void;
  setTheme: (t: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue>({ theme: "light", toggle: () => {}, setTheme: () => {} });

function show(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.classList.toggle("light", theme === "light");
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    // Anything else, such as the old "soft" mode, becomes light.
    const saved: Theme = localStorage.getItem("theme") === "dark" ? "dark" : "light";
    show(saved); // before the first paint, so the page never flashes the other theme
    return saved;
  });

  useEffect(() => {
    show(theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, toggle: () => setTheme(t => (t === "dark" ? "light" : "dark")), setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
