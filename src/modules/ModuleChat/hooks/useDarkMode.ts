import { useEffect, useState } from "react";

export function useDarkMode() {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    // Verificar preferência salva ou preferência do sistema
    const saved = localStorage.getItem("darkMode");
    if (saved !== null) return saved === "true";
    
    // Verificar preferência do sistema
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  useEffect(() => {
    const root = document.documentElement;
    
    if (isDarkMode) {
      root.classList.add("dark-mode");
      root.classList.remove("light-mode");
    } else {
      root.classList.add("light-mode");
      root.classList.remove("dark-mode");
    }
    
    // Salvar preferência
    localStorage.setItem("darkMode", isDarkMode.toString());
  }, [isDarkMode]);

  // Escutar mudanças de preferência do sistema
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    
    const handleChange = (e: MediaQueryListEvent) => {
      if (localStorage.getItem("darkMode") === null) {
        setIsDarkMode(e.matches);
      }
    };
    
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  const toggle = () => setIsDarkMode(!isDarkMode);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("module-chat-dark-mode-change", { detail: { isDarkMode } }),
    );
  }, [isDarkMode]);

  return { isDarkMode, toggle };
}
