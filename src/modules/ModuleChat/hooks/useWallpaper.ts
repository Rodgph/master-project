import { useEffect, useState } from "react";

export function useWallpaper() {
  const [wallpaperUrl, setWallpaperUrl] = useState<string | null>(() => {
    const storedValue = localStorage.getItem("wallpaperUrl");
    const normalizedValue = storedValue?.trim() ?? "";
    return normalizedValue || null;
  });

  useEffect(() => {
    document.documentElement.classList.remove("has-wallpaper");
    document.documentElement.style.removeProperty("--wallpaper-url");

    const normalizedValue = wallpaperUrl?.trim() ?? "";

    if (!normalizedValue) {
      localStorage.removeItem("wallpaperUrl");
      return;
    }

    localStorage.setItem("wallpaperUrl", normalizedValue);
  }, [wallpaperUrl]);

  const changeWallpaper = (url: string | null) => {
    const normalizedUrl = url?.trim() ?? "";
    setWallpaperUrl(normalizedUrl || null);
  };

  return { wallpaperUrl, changeWallpaper };
}
