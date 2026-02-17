import { useEffect, useState } from "react";

export type FontSize = "small" | "medium" | "large";

const FONT_SIZES = {
  small: "14px",
  medium: "16px",
  large: "18px",
};

const FONT_SCALES = {
  small: "0.9",
  medium: "1",
  large: "1.15",
};

export function useFontSize() {
  const [fontSize, setFontSize] = useState<FontSize>(() => {
    const saved = localStorage.getItem("fontSize") as FontSize;
    return saved || "medium";
  });

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--font-size", FONT_SIZES[fontSize]);
    root.style.setProperty("--font-scale", FONT_SCALES[fontSize]);
    localStorage.setItem("fontSize", fontSize);
  }, [fontSize]);

  const changeFontSize = (size: FontSize) => {
    setFontSize(size);
  };

  return { fontSize, changeFontSize };
}
