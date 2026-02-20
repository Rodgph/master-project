import { FiSend } from "react-icons/fi";
import { ButtonBase } from "./ButtonBase";

type DirectMessageSendButtonProps = {
  disabled: boolean;
};

export function DirectMessageSendButton({ disabled }: DirectMessageSendButtonProps) {
  return (
    <ButtonBase className="direct-message-send-button" disabled={disabled} type="submit" variant="primary">
      <FiSend />
    </ButtonBase>
  );
}
