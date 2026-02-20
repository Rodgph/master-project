import { IoPlayOutline } from "react-icons/io5";
import { ButtonBase } from "./ButtonBase";

type StoryViewerHoldButtonProps = {
  isActive: boolean;
  onHoldEnd: () => void;
  onHoldStart: () => void;
};

export function StoryViewerHoldButton({
  isActive,
  onHoldEnd,
  onHoldStart,
}: StoryViewerHoldButtonProps) {
  return (
    <ButtonBase
      className={`story-viewer-hold-button${isActive ? " is-active" : ""}`}
      onMouseDown={onHoldStart}
      onMouseLeave={onHoldEnd}
      onMouseUp={onHoldEnd}
      onTouchEnd={onHoldEnd}
      onTouchStart={onHoldStart}
      type="button"
      variant="ghost"
    >
      <IoPlayOutline size={14} />
    </ButtonBase>
  );
}
