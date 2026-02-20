import { FiSend } from "react-icons/fi";
import { ButtonBase } from "./ButtonBase";

type StoryViewerSendButtonProps = {
  disabled: boolean;
};

export function StoryViewerSendButton({ disabled }: StoryViewerSendButtonProps) {
  return (
    <ButtonBase className="story-viewer-footer-button" disabled={disabled} type="submit" variant="primary">
      <FiSend size={14} />
    </ButtonBase>
  );
}
