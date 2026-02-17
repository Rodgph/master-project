import type { RefObject } from "react";
import { BsFillReplyFill } from "react-icons/bs";
import { FaRegStar, FaRegTrashAlt, FaStar } from "react-icons/fa";
import { MdContentCopy, MdEdit, MdForward, MdOutlinePushPin } from "react-icons/md";
import "./ContextMenus.css";

type MessageContextMenuProps = {
  canDeleteContextMessage: boolean;
  canEditContextMessage: boolean;
  canFavoriteForAll: boolean;
  favoriteScopeMenuPosition: {
    left: number;
    top: number;
  } | null;
  favoriteScopeTriggerRef: RefObject<HTMLDivElement | null>;
  isContextMessageFavorited: boolean;
  isContextMessagePinned: boolean;
  isContextMessageSelectedForReply: boolean;
  isFavoriteScopeMenuOpen: boolean;
  menu: {
    visible: boolean;
    x: number;
    y: number;
    messageId: string | null;
  };
  onCloseFavoriteScopeMenu: () => void;
  onCopy: (messageId: string) => void;
  onDelete: (messageId: string) => void;
  onFavoriteForAll: (messageId: string) => void;
  onForward: (messageId: string) => void;
  onKeepFavoriteScopeMenuOpen: () => void;
  onOpenFavoriteScopeMenu: () => void;
  onScheduleFavoriteScopeMenuClose: () => void;
  onStartEdit: (messageId: string) => void;
  onToggleFavorite: (messageId: string) => void;
  onTogglePinned: (messageId: string) => void;
  onToggleReply: (messageId: string) => void;
};

export function MessageContextMenu({
  canDeleteContextMessage,
  canEditContextMessage,
  canFavoriteForAll,
  favoriteScopeMenuPosition,
  favoriteScopeTriggerRef,
  isContextMessageFavorited,
  isContextMessagePinned,
  isContextMessageSelectedForReply,
  isFavoriteScopeMenuOpen,
  menu,
  onCloseFavoriteScopeMenu,
  onCopy,
  onDelete,
  onFavoriteForAll,
  onForward,
  onKeepFavoriteScopeMenuOpen,
  onOpenFavoriteScopeMenu,
  onScheduleFavoriteScopeMenuClose,
  onStartEdit,
  onToggleFavorite,
  onTogglePinned,
  onToggleReply,
}: MessageContextMenuProps) {
  if (!menu.visible) {
    return null;
  }

  return (
    <div
      className="context-menu"
      style={{
        left: menu.x,
        position: "fixed",
        top: menu.y,
        zIndex: 1000,
      }}
    >
      <button
        aria-label={isContextMessageSelectedForReply ? "Remover resposta" : "Adicionar resposta"}
        className="context-menu-item"
        onClick={() => {
          if (menu.messageId) {
            onToggleReply(menu.messageId);
          }
        }}
        title={isContextMessageSelectedForReply ? "Remover resposta" : "Adicionar resposta"}
        type="button"
      >
        <BsFillReplyFill />
      </button>
      <button
        aria-label="Copiar mensagem"
        className="context-menu-item"
        onClick={() => {
          if (menu.messageId) {
            onCopy(menu.messageId);
          }
        }}
        title="Copiar mensagem"
        type="button"
      >
        <MdContentCopy />
      </button>
      <button
        aria-label="Encaminhar mensagem"
        className="context-menu-item"
        onClick={() => {
          if (menu.messageId) {
            onForward(menu.messageId);
          }
        }}
        title="Encaminhar mensagem"
        type="button"
      >
        <MdForward />
      </button>
      <div
        className="context-menu-favorite-wrapper"
        onMouseEnter={onOpenFavoriteScopeMenu}
        onMouseLeave={onScheduleFavoriteScopeMenuClose}
        ref={favoriteScopeTriggerRef}
      >
        <button
          aria-label="Favoritar mensagem"
          className={`context-menu-item context-menu-item--has-submenu${isContextMessageFavorited ? " context-menu-item--active" : ""}`}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (isFavoriteScopeMenuOpen) {
              onCloseFavoriteScopeMenu();
            } else {
              onOpenFavoriteScopeMenu();
            }
          }}
          type="button"
        >
          {isContextMessageFavorited ? <FaStar /> : <FaRegStar />}
        </button>
        {isFavoriteScopeMenuOpen && menu.messageId && favoriteScopeMenuPosition ? (
          <div
            className="context-menu-favorite-submenu"
            onMouseEnter={onKeepFavoriteScopeMenuOpen}
            onMouseLeave={onScheduleFavoriteScopeMenuClose}
            style={{
              left: favoriteScopeMenuPosition.left,
              top: favoriteScopeMenuPosition.top,
            }}
          >
            <button
              className="context-menu-favorite-submenu-item"
              onClick={() => {
                onToggleFavorite(menu.messageId!);
              }}
              type="button"
            >
              {isContextMessageFavorited ? "Remover de mim" : "Apenas para mim"}
            </button>
            <button
              className="context-menu-favorite-submenu-item"
              disabled={!canFavoriteForAll}
              onClick={() => {
                onFavoriteForAll(menu.messageId!);
              }}
              type="button"
            >
              Para todos
            </button>
          </div>
        ) : null}
      </div>
      <button
        aria-label={isContextMessagePinned ? "Desfixar mensagem" : "Fixar mensagem"}
        className={`context-menu-item${isContextMessagePinned ? " context-menu-item--active" : ""}`}
        onClick={() => {
          if (menu.messageId) {
            onTogglePinned(menu.messageId);
          }
        }}
        title={isContextMessagePinned ? "Desfixar mensagem" : "Fixar mensagem"}
        type="button"
      >
        <MdOutlinePushPin />
      </button>
      {canEditContextMessage ? (
        <button
          aria-label="Editar mensagem"
          className="context-menu-item"
          onClick={() => {
            if (menu.messageId) {
              onStartEdit(menu.messageId);
            }
          }}
          title="Editar mensagem"
          type="button"
        >
          <MdEdit />
        </button>
      ) : null}
      {canDeleteContextMessage ? (
        <button
          aria-label="Apagar mensagem"
          className="context-menu-item context-menu-item--danger"
          onClick={() => {
            if (menu.messageId) {
              onDelete(menu.messageId);
            }
          }}
          title="Apagar mensagem"
          type="button"
        >
          <FaRegTrashAlt />
        </button>
      ) : null}
    </div>
  );
}
