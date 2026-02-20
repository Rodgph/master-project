import { GoMute } from "react-icons/go";
import { ButtonBase } from "./ButtonBase";

type StoryViewerMuteButtonProps = {
  onClick: () => void;
};

export function StoryViewerMuteButton({ onClick }: StoryViewerMuteButtonProps) {
  return (
    <ButtonBase className="story-viewer-volume-button" onClick={onClick} type="button" variant="ghost">
      <GoMute size={13} />
    </ButtonBase>
  );
}
