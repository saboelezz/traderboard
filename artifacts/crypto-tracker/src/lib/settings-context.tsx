import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { useGetSettings } from "@workspace/api-client-react";
import { translations, Language, T } from "./i18n";

type Theme = "light" | "dark" | "high-contrast";

interface SettingsContextValue {
  language: Language;
  theme: Theme;
  privacyMode: boolean;
  t: T;
  setLanguage: (lang: Language) => void;
  setTheme: (theme: Theme) => void;
  setPrivacyMode: (v: boolean) => void;
  isRTL: boolean;
}

const SettingsContext = createContext<SettingsContextValue>({
  language: "en",
  theme: "dark",
  privacyMode: false,
  t: translations.en,
  setLanguage: () => {},
  setTheme: () => {},
  setPrivacyMode: () => {},
  isRTL: false,
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { data: settings } = useGetSettings();
  const [language, setLanguageState] = useState<Language>("en");
  const [theme, setThemeState] = useState<Theme>("dark");
  const [privacyMode, setPrivacyModeState] = useState(false);

  useEffect(() => {
    if (settings) {
      setLanguageState(settings.language as Language);
      setThemeState(settings.theme as Theme);
      setPrivacyModeState(settings.privacyMode);
    }
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("light", "dark", "high-contrast");
    root.classList.add(theme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("lang", language);
    root.setAttribute("dir", language === "ar" ? "rtl" : "ltr");
  }, [language]);

  const setLanguage = (lang: Language) => setLanguageState(lang);
  const setTheme = (t: Theme) => setThemeState(t);
  const setPrivacyMode = (v: boolean) => setPrivacyModeState(v);

  const t = translations[language];
  const isRTL = language === "ar";

  return (
    <SettingsContext.Provider
      value={{ language, theme, privacyMode, t, setLanguage, setTheme, setPrivacyMode, isRTL }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
