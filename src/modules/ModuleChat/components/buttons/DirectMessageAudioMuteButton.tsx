import { FiVolume2, FiVolumeX } from "react-icons/fi";
import { ButtonBase } from "./ButtonBase";

type DirectMessageAudioMuteButtonProps = {
  isMuted: boolean;
  onClick: () => void;
};

export function DirectMessageAudioMuteButton({
  isMuted,
  onClick,
}: DirectMessageAudioMuteButtonProps) {
  return (
    <ButtonBase
      className="direct-message-audio-control-button"
      onClick={onClick}
      type="button"
      variant="primary"
    >
      {isMuted ? <FiVolumeX /> : <FiVolume2 />}
    </ButtonBase>
  );
}
