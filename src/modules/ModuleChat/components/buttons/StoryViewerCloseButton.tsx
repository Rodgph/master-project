import { IoClose } from "react-icons/io5";
import { ButtonBase } from "./ButtonBase";

type StoryViewerCloseButtonProps = {
  onClick: () => void;
};

export function StoryViewerCloseButton({ onClick }: StoryViewerCloseButtonProps) {
  return (
    <ButtonBase className="story-viewer-close-button" onClick={onClick} type="button" variant="ghost">
      <IoClose size={18} />
    </ButtonBase>
  );
}
