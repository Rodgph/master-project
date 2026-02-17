import { MdOutlinePushPin } from "react-icons/md";
import "./ContextMenus.css";

type PinnedMessageContextMenuProps = {
  menu: {
    visible: boolean;
    x: number;
    y: number;
    messageId: string | null;
  };
  onRemovePinnedMessage: (messageId: string) => void;
};

export function PinnedMessageContextMenu({
  menu,
  onRemovePinnedMessage,
}: PinnedMessageContextMenuProps) {
  if (!menu.visible) {
    return null;
  }

  return (
    <div
      className="direct-message-pinned-context-menu"
      style={{
        left: menu.x,
        top: menu.y,
      }}
    >
      <button
        className="direct-message-pinned-context-action"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (menu.messageId) {
            onRemovePinnedMessage(menu.messageId);
          }
        }}
        type="button"
      >
        <MdOutlinePushPin />
        Remover dos fixados
      </button>
    </div>
  );
}
