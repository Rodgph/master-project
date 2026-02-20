import { MdOutlineKeyboardVoice } from "react-icons/md";
import { ButtonBase } from "./ButtonBase";

type StoryViewerVoiceButtonProps = {
  isActive: boolean;
  onPressEnd: () => void;
  onPressStart: () => void;
};

export function StoryViewerVoiceButton({
  isActive,
  onPressEnd,
  onPressStart,
}: StoryViewerVoiceButtonProps) {
  return (
    <ButtonBase
      className={`story-viewer-footer-button${isActive ? " is-active" : ""}`}
      onMouseDown={onPressStart}
      onMouseLeave={onPressEnd}
      onMouseUp={onPressEnd}
      onTouchEnd={onPressEnd}
      onTouchStart={onPressStart}
      type="button"
      variant="ghost"
    >
      <MdOutlineKeyboardVoice size={15} />
    </ButtonBase>
  );
}
