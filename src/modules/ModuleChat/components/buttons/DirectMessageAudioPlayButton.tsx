import { IoPause, IoPlay } from "react-icons/io5";
import { ButtonBase } from "./ButtonBase";

type DirectMessageAudioPlayButtonProps = {
  isPlaying: boolean;
  onClick: () => void;
};

export function DirectMessageAudioPlayButton({
  isPlaying,
  onClick,
}: DirectMessageAudioPlayButtonProps) {
  return (
    <ButtonBase
      className="direct-message-audio-control-button"
      onClick={onClick}
      type="button"
      variant="primary"
    >
      {isPlaying ? <IoPause /> : <IoPlay />}
    </ButtonBase>
  );
}
