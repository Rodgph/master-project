import { BsEmojiSmile } from "react-icons/bs";
import { ButtonBase } from "./ButtonBase";

type DirectMessageEmojiButtonProps = {
  disabled?: boolean;
  onClick?: () => void;
};

export function DirectMessageEmojiButton({ disabled = false, onClick }: DirectMessageEmojiButtonProps) {
  return (
    <ButtonBase
      className="direct-message-emoji-button"
      disabled={disabled}
      onClick={onClick}
      type="button"
      variant="primary"
    >
      <BsEmojiSmile />
    </ButtonBase>
  );
}
