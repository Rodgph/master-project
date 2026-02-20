import { IoMdNotifications, IoMdNotificationsOff } from "react-icons/io";
import {
  MdDarkMode,
  MdDownload,
  MdLightMode,
  MdPalette,
  MdTextFields,
  MdVolumeOff,
  MdVolumeUp,
  MdWallpaper,
} from "react-icons/md";
import "./ChatContextMenu.css";

const CONTEXT_MENU_VIEWPORT_PADDING = 8;

type ChatContextMenuProps = {
  visible: boolean;
  x: number;
  y: number;
  onClose: () => void;
  onToggleNotifications: () => void;
  onToggleDarkMode: () => void;
  onOpenThemeSelector: () => void;
  onOpenFontSelector: () => void;
  onOpenWallpaperSelector: () => void;
  onDownloadMessages: () => void;
  onToggleSound: () => void;
  notificationsEnabled: boolean;
  darkModeEnabled: boolean;
  soundEnabled: boolean;
};

export function ChatContextMenu({
  visible,
  x,
  y,
  onClose,
  onToggleNotifications,
  onToggleDarkMode,
  onOpenThemeSelector,
  onOpenFontSelector,
  onOpenWallpaperSelector,
  onDownloadMessages,
  onToggleSound,
  notificationsEnabled,
  darkModeEnabled,
  soundEnabled,
}: ChatContextMenuProps) {
  if (!visible) {
    return null;
  }

  const menuWidth = 240;
  const menuHeight = 360;
  const maxX = window.innerWidth - menuWidth - CONTEXT_MENU_VIEWPORT_PADDING;
  const maxY = window.innerHeight - menuHeight - CONTEXT_MENU_VIEWPORT_PADDING;
  const safeX = Math.max(CONTEXT_MENU_VIEWPORT_PADDING, Math.min(x, maxX));
  const safeY = Math.max(CONTEXT_MENU_VIEWPORT_PADDING, Math.min(y, maxY));

  return (
    <div
      className="chat-context-menu"
      onContextMenu={(event) => event.preventDefault()}
      style={{ left: safeX, top: safeY }}
    >
      <div className="chat-context-menu-section">
        <span className="chat-context-menu-section-title">Notificacoes</span>

        <button
          className="chat-context-menu-item"
          onClick={() => {
            onToggleNotifications();
            onClose();
          }}
          type="button"
        >
          {notificationsEnabled ? (
            <>
              <IoMdNotificationsOff className="chat-context-menu-icon" />
              <span>Silenciar chat</span>
            </>
          ) : (
            <>
              <IoMdNotifications className="chat-context-menu-icon" />
              <span>Ativar notificacoes</span>
            </>
          )}
        </button>

        <button
          className="chat-context-menu-item"
          onClick={() => {
            onToggleSound();
            onClose();
          }}
          type="button"
        >
          {soundEnabled ? (
            <>
              <MdVolumeOff className="chat-context-menu-icon" />
              <span>Silenciar sons</span>
            </>
          ) : (
            <>
              <MdVolumeUp className="chat-context-menu-icon" />
              <span>Ativar sons</span>
            </>
          )}
        </button>
      </div>

      <div className="chat-context-menu-section">
        <span className="chat-context-menu-section-title">Aparencia</span>

        <button
          className="chat-context-menu-item"
          onClick={() => {
            onToggleDarkMode();
            onClose();
          }}
          type="button"
        >
          {darkModeEnabled ? (
            <>
              <MdLightMode className="chat-context-menu-icon" />
              <span>Modo claro</span>
            </>
          ) : (
            <>
              <MdDarkMode className="chat-context-menu-icon" />
              <span>Modo escuro</span>
            </>
          )}
        </button>

        <button
          className="chat-context-menu-item"
          onClick={() => {
            onOpenThemeSelector();
            onClose();
          }}
          type="button"
        >
          <MdPalette className="chat-context-menu-icon" />
          <span>Temas customizados</span>
        </button>

        <button
          className="chat-context-menu-item"
          onClick={() => {
            onOpenFontSelector();
            onClose();
          }}
          type="button"
        >
          <MdTextFields className="chat-context-menu-icon" />
          <span>Tamanho da fonte</span>
        </button>

        <button
          className="chat-context-menu-item"
          onClick={() => {
            onOpenWallpaperSelector();
            onClose();
          }}
          type="button"
        >
          <MdWallpaper className="chat-context-menu-icon" />
          <span>Papel de parede</span>
        </button>
      </div>

      <div className="chat-context-menu-section">
        <span className="chat-context-menu-section-title">Dados</span>

        <button
          className="chat-context-menu-item"
          onClick={() => {
            onDownloadMessages();
            onClose();
          }}
          type="button"
        >
          <MdDownload className="chat-context-menu-icon" />
          <span>Baixar conversa</span>
        </button>
      </div>
    </div>
  );
}

