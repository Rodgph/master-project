import "./ContextMenus.css";

type CurrentUserContextMenuProps = {
  canToggleFollowCurrentUser: boolean;
  isCurrentUserFollowLoading: boolean;
  isFollowingCurrentUser: boolean;
  menu: {
    visible: boolean;
    x: number;
    y: number;
  };
  onToggleFollow: () => void;
  onViewMedia: () => void;
};

export function CurrentUserContextMenu({
  canToggleFollowCurrentUser,
  isCurrentUserFollowLoading,
  isFollowingCurrentUser,
  menu,
  onToggleFollow,
  onViewMedia,
}: CurrentUserContextMenuProps) {
  if (!menu.visible || !canToggleFollowCurrentUser) {
    return null;
  }

  return (
    <div
      className="current-user-context-menu"
      style={{
        left: menu.x,
        top: menu.y,
      }}
    >
      <button
        className="current-user-context-action"
        disabled={isCurrentUserFollowLoading}
        onClick={onToggleFollow}
        type="button"
      >
        {isCurrentUserFollowLoading
          ? "Atualizando follow..."
          : isFollowingCurrentUser
            ? "Parar de seguir"
            : "Seguir"}
      </button>
      <button
        className="current-user-context-action"
        onClick={onViewMedia}
        type="button"
      >
        Ver mídias
      </button>
    </div>
  );
}
