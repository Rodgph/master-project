import { ButtonBase } from "./ButtonBase";
import "./StoryViewerNavButton.css";

type StoryViewerNavButtonProps = {
  ariaLabel: string;
  direction: "left" | "right";
  onClick: () => void;
};

export function StoryViewerNavButton({
  ariaLabel,
  direction,
  onClick,
}: StoryViewerNavButtonProps) {
  return (
    <ButtonBase
      aria-label={ariaLabel}
      className={`story-viewer-nav-zone story-viewer-nav-zone--${direction}`}
      onClick={onClick}
      type="button"
      variant="ghost"
    />
  );
}
