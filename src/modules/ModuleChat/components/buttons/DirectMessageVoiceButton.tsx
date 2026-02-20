import { FaStop } from "react-icons/fa";
import { MdOutlineKeyboardVoice } from "react-icons/md";
import { ButtonBase } from "./ButtonBase";

type DirectMessageVoiceButtonProps = {
  disabled: boolean;
  isRecording: boolean;
  onClick: () => void;
  recordingTimeLabel: string;
};

export function DirectMessageVoiceButton({
  disabled,
  isRecording,
  onClick,
  recordingTimeLabel,
}: DirectMessageVoiceButtonProps) {
  return (
    <ButtonBase
      className={`direct-message-voice-button ${isRecording ? "recording direct-message-voice-button--full" : ""}`}
      disabled={disabled}
      onClick={onClick}
      type="button"
      variant="primary"
    >
      {isRecording ? (
        <span className="recording-indicator">
          <span className="recording-indicator-left">
            <span className="recording-dot"></span>
            {recordingTimeLabel}
          </span>
          <FaStop className="recording-stop-icon" />
        </span>
      ) : (
        <MdOutlineKeyboardVoice />
      )}
    </ButtonBase>
  );
}
