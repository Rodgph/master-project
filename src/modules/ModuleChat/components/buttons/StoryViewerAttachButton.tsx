import { FiPaperclip } from "react-icons/fi";
import { ButtonBase } from "./ButtonBase";

type StoryViewerAttachButtonProps = {
  onClick: () => void;
};

export function StoryViewerAttachButton({ onClick }: StoryViewerAttachButtonProps) {
  return (
    <ButtonBase className="story-viewer-footer-button" onClick={onClick} type="button" variant="ghost">
      <FiPaperclip size={14} />
    </ButtonBase>
  );
}
