import { useEffect, useState } from "react";
import { DEFAULT_THEMES, type ThemeOption } from "../auth/chatSettingsService";

type DarkModeChangeEvent = CustomEvent<{ isDarkMode?: boolean }>;

export function useAppTheme() {
  const [currentTheme, setCurrentTheme] = useState<ThemeOption>(() => {
    const saved = localStorage.getItem("appTheme");
    return saved ? JSON.parse(saved) : DEFAULT_THEMES[0];
  });
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem("darkMode");

    if (saved !== null) {
      return saved === "true";
    }

    return true;
  });

  useEffect(() => {
    function syncDarkModeFromStorage() {
      const saved = localStorage.getItem("darkMode");

      if (saved !== null) {
        setIsDarkMode(saved === "true");
      }
    }

    function handleDarkModeChange(event: Event) {
      const customEvent = event as DarkModeChangeEvent;

      if (typeof customEvent.detail?.isDarkMode === "boolean") {
        setIsDarkMode(customEvent.detail.isDarkMode);
        return;
      }

      syncDarkModeFromStorage();
    }

    window.addEventListener("storage", syncDarkModeFromStorage);
    window.addEventListener("module-chat-dark-mode-change", handleDarkModeChange);

    return () => {
      window.removeEventListener("storage", syncDarkModeFromStorage);
      window.removeEventListener("module-chat-dark-mode-change", handleDarkModeChange);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;

    const appliedTheme = isDarkMode
      ? {
          background: currentTheme.background_color,
          border: currentTheme.accent_color,
          secondary: currentTheme.secondary_color,
          text: currentTheme.text_color,
        }
      : {
          background: "#ffffff",
          border: "#d6d6d6",
          secondary: "#f1f1f1",
          text: "#121212",
        };

    root.style.setProperty("--primary-color", currentTheme.primary_color);
    root.style.setProperty("--secondary-color", appliedTheme.secondary);
    root.style.setProperty("--background-color", appliedTheme.background);
    root.style.setProperty("--surface-color", appliedTheme.background);
    root.style.setProperty("--text-color", appliedTheme.text);
    root.style.setProperty("--border-color", appliedTheme.border);

    localStorage.setItem("appTheme", JSON.stringify(currentTheme));
  }, [currentTheme, isDarkMode]);

  const setTheme = (theme: ThemeOption) => {
    setCurrentTheme(theme);
  };

  return { currentTheme, setTheme };
}
