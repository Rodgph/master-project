import { useState } from "react";
import { IoClose } from "react-icons/io5";
import { MdCheck, MdWallpaper, MdUpload, MdImage } from "react-icons/md";
import "./WallpaperSelector.css";

type WallpaperOption = {
  id: string;
  name: string;
  url: string;
  thumbnail: string;
  category: "solid" | "gradient" | "pattern" | "custom";
};

type WallpaperSelectorProps = {
  isOpen: boolean;
  onClose: () => void;
  currentWallpaperUrl: string | null;
  onSelectWallpaper: (wallpaperUrl: string | null) => void;
};

export function WallpaperSelector({
  isOpen,
  onClose,
  currentWallpaperUrl,
  onSelectWallpaper,
}: WallpaperSelectorProps) {
  const [selectedCategory, setSelectedCategory] = useState<"all" | "solid" | "gradient" | "pattern" | "custom">("all");

  const defaultWallpapers: WallpaperOption[] = [
    {
      id: "none",
      name: "Nenhum",
      url: "",
      thumbnail: "",
      category: "solid",
    },
    {
      id: "dark-gradient",
      name: "Gradiente Escuro",
      url: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
      thumbnail: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
      category: "gradient",
    },
    {
      id: "ocean-gradient",
      name: "Gradiente Oceano",
      url: "linear-gradient(135deg, #667eea 0%, #00d2ff 100%)",
      thumbnail: "linear-gradient(135deg, #667eea 0%, #00d2ff 100%)",
      category: "gradient",
    },
    {
      id: "sunset-gradient",
      name: "Gradiente Pôr do Sol",
      url: "linear-gradient(135deg, #ff6b6b 0%, #feca57 100%)",
      thumbnail: "linear-gradient(135deg, #ff6b6b 0%, #feca57 100%)",
      category: "gradient",
    },
    {
      id: "forest-gradient",
      name: "Gradiente Floresta",
      url: "linear-gradient(135deg, #56ab2f 0%, #a8e063 100%)",
      thumbnail: "linear-gradient(135deg, #56ab2f 0%, #a8e063 100%)",
      category: "gradient",
    },
    {
      id: "solid-dark",
      name: "Sólido Escuro",
      url: "#0a0a0a",
      thumbnail: "#0a0a0a",
      category: "solid",
    },
    {
      id: "solid-blue",
      name: "Sólido Azul",
      url: "#1e3a8a",
      thumbnail: "#1e3a8a",
      category: "solid",
    },
    {
      id: "solid-purple",
      name: "Sólido Roxo",
      url: "#581c87",
      thumbnail: "#581c87",
      category: "solid",
    },
  ];

  const filteredWallpapers = selectedCategory === "all"
    ? defaultWallpapers
    : defaultWallpapers.filter(w => w.category === selectedCategory);

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        onSelectWallpaper(dataUrl);
        onClose();
      };
      reader.readAsDataURL(file);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="wallpaper-selector-overlay" onClick={onClose}>
      <div
        className="wallpaper-selector-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="wallpaper-selector-header">
          <h3>
            <MdWallpaper className="wallpaper-icon" />
            Papel de Parede
          </h3>
          <button
            className="wallpaper-selector-close"
            onClick={onClose}
            aria-label="Fechar"
          >
            <IoClose />
          </button>
        </div>

        <div className="wallpaper-selector-categories">
          <button
            className={`wallpaper-category-btn ${selectedCategory === "all" ? "wallpaper-category-btn--active" : ""
              }`}
            onClick={() => setSelectedCategory("all")}
          >
            Todos
          </button>
          <button
            className={`wallpaper-category-btn ${selectedCategory === "solid" ? "wallpaper-category-btn--active" : ""
              }`}
            onClick={() => setSelectedCategory("solid")}
          >
            Sólidos
          </button>
          <button
            className={`wallpaper-category-btn ${selectedCategory === "gradient" ? "wallpaper-category-btn--active" : ""
              }`}
            onClick={() => setSelectedCategory("gradient")}
          >
            Gradientes
          </button>
          <button
            className={`wallpaper-category-btn ${selectedCategory === "custom" ? "wallpaper-category-btn--active" : ""
              }`}
            onClick={() => setSelectedCategory("custom")}
          >
            Personalizado
          </button>
        </div>

        <div className="wallpaper-selector-content">
          {selectedCategory === "custom" ? (
            <div className="wallpaper-upload-section">
              <label className="wallpaper-upload-label">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="wallpaper-upload-input"
                />
                <div className="wallpaper-upload-area">
                  <MdUpload className="wallpaper-upload-icon" />
                  <span>Clique para fazer upload</span>
                  <span className="wallpaper-upload-hint">
                    JPG, PNG, GIF (máx. 5MB)
                  </span>
                </div>
              </label>
            </div>
          ) : (
            <div className="wallpaper-grid">
              {filteredWallpapers.map((wallpaper) => (
                <button
                  key={wallpaper.id}
                  className={`wallpaper-item ${currentWallpaperUrl === wallpaper.url ? "wallpaper-item--selected" : ""
                    }`}
                  onClick={() => {
                    onSelectWallpaper(wallpaper.url || null);
                    onClose();
                  }}
                >
                  <div
                    className="wallpaper-preview"
                    style={{ background: wallpaper.thumbnail || "#f0f0f0" }}
                  >
                    {wallpaper.id === "none" && (
                      <div className="wallpaper-none-indicator">
                        <MdImage />
                        <span>Nenhum</span>
                      </div>
                    )}
                  </div>

                  <span className="wallpaper-name">{wallpaper.name}</span>

                  {currentWallpaperUrl === wallpaper.url && (
                    <MdCheck className="wallpaper-selected-icon" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
