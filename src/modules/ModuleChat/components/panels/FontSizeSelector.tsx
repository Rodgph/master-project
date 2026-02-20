import { IoClose } from "react-icons/io5";
import { MdCheck, MdTextFields } from "react-icons/md";
import { FONT_SIZES } from "../../auth/chatSettingsService";
import "./FontSizeSelector.css";

type FontSizeSelectorProps = {
  isOpen: boolean;
  onClose: () => void;
  currentFontSize: "small" | "medium" | "large";
  onSelectFontSize: (size: "small" | "medium" | "large") => void;
};

export function FontSizeSelector({
  isOpen,
  onClose,
  currentFontSize,
  onSelectFontSize,
}: FontSizeSelectorProps) {
  if (!isOpen) return null;

  const fontSizes = [
    { id: "small", label: "Pequeno", size: "12px", description: "Ideal para economizar espaço" },
    { id: "medium", label: "Médio", size: "14px", description: "Tamanho padrão" },
    { id: "large", label: "Grande", size: "16px", description: "Melhor legibilidade" },
  ] as const;

  return (
    <div className="font-size-selector-overlay" onClick={onClose}>
      <div
        className="font-size-selector-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="font-size-selector-header">
          <h3>
            <MdTextFields className="font-size-icon" />
            Tamanho da Fonte
          </h3>
          <button
            className="font-size-selector-close"
            onClick={onClose}
            aria-label="Fechar"
          >
            <IoClose />
          </button>
        </div>

        <div className="font-size-selector-content">
          {fontSizes.map((size) => (
            <button
              key={size.id}
              className={`font-size-option ${size.id === currentFontSize ? "font-size-option--selected" : ""
                }`}
              onClick={() => {
                onSelectFontSize(size.id);
                onClose();
              }}
            >
              <div className="font-size-preview">
                <span
                  className="font-size-preview-text"
                  style={{ fontSize: size.size }}
                >
                  Aa
                </span>
                {size.id === currentFontSize && (
                  <MdCheck className="font-size-selected-icon" />
                )}
              </div>

              <div className="font-size-info">
                <span className="font-size-label">{size.label}</span>
                <span className="font-size-description">{size.description}</span>
              </div>
            </button>
          ))}
        </div>

        <div className="font-size-sample">
          <span className="font-size-sample-text" style={{ fontSize: FONT_SIZES[currentFontSize] }}>
            Este é um exemplo de como o texto aparecerá com o tamanho selecionado.
          </span>
        </div>
      </div>
    </div>
  );
}

