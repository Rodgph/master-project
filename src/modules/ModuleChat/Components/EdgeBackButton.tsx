import { useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "./EdgeBackButton.css";

type EdgeBackButtonProps = {
  ariaLabel?: string;
  className?: string;
  enableEscape?: boolean;
  fallbackPath?: string;
  side?: "left" | "right";
  title?: string;
};

export function EdgeBackButton({
  ariaLabel = "Voltar",
  className = "",
  enableEscape = true,
  fallbackPath = "/",
  side = "left",
  title = "Voltar",
}: EdgeBackButtonProps) {
  const navigate = useNavigate();

  const handleBack = useCallback(() => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }

    navigate(fallbackPath);
  }, [fallbackPath, navigate]);

  useEffect(() => {
    if (!enableEscape) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }

      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }

      handleBack();
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [enableEscape, handleBack]);

  return (
    <button
      aria-label={ariaLabel}
      className={`edge-back-button edge-back-button--${side}${className ? ` ${className}` : ""}`}
      onClick={handleBack}
      title={title}
      type="button"
    />
  );
}
