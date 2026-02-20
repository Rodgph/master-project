import { IoClose } from "react-icons/io5";
import { MdCheck } from "react-icons/md";
import { DEFAULT_THEMES } from "../../auth/chatSettingsService";
import "./ThemeSelectorModal.css";

type ThemeSelectorModalProps = {
  isOpen: boolean;
  onClose: () => void;
  currentThemeId: string;
  onSelectTheme: (themeId: string) => void;
};

export function ThemeSelectorModal({
  isOpen,
  onClose,
  currentThemeId,
  onSelectTheme,
}: ThemeSelectorModalProps) {
  if (!isOpen) return null;

  return (
    <div className="theme-selector-overlay" onClick={onClose}>
      <div
        className="theme-selector-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="theme-selector-header">
          <h3>Escolher Tema</h3>
          <button
            className="theme-selector-close"
            onClick={onClose}
            aria-label="Fechar"
          >
            <IoClose />
          </button>
        </div>

        <div className="theme-selector-grid">
          {DEFAULT_THEMES.map((theme) => (
            <button
              key={theme.id}
              className={`theme-selector-item ${theme.id === currentThemeId ? "theme-selector-item--selected" : ""
                }`}
              onClick={() => {
                onSelectTheme(theme.id);
                onClose();
              }}
            >
              <div className="theme-preview">
                <div
                  className="theme-preview-primary"
                  style={{ backgroundColor: theme.primary_color }}
                />
                <div
                  className="theme-preview-secondary"
                  style={{ backgroundColor: theme.secondary_color }}
                />
                <div
                  className="theme-preview-background"
                  style={{ backgroundColor: theme.background_color }}
                />
                <div
                  className="theme-preview-accent"
                  style={{ backgroundColor: theme.accent_color }}
                />
              </div>

              <span className="theme-name">{theme.name}</span>

              {theme.id === currentThemeId && (
                <MdCheck className="theme-selected-icon" />
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

