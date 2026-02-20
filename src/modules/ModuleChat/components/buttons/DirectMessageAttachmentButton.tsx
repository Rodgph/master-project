import { MdAttachFile } from "react-icons/md";
import { ButtonBase } from "./ButtonBase";

type DirectMessageAttachmentButtonProps = {
  disabled: boolean;
  onClick: () => void;
};

export function DirectMessageAttachmentButton({ disabled, onClick }: DirectMessageAttachmentButtonProps) {
  return (
    <ButtonBase
      className="direct-message-attachment-button"
      disabled={disabled}
      onClick={onClick}
      type="button"
      variant="primary"
    >
      <MdAttachFile />
    </ButtonBase>
  );
}
