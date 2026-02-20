import type { ChangeEvent } from "react";

type DirectMessageInputProps = {
  disabled: boolean;
  isEditing: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  value: string;
};

export function DirectMessageInput({
  disabled,
  isEditing,
  onChange,
  value,
}: DirectMessageInputProps) {
  return (
    <input
      autoComplete="on"
      autoCorrect="on"
      className="direct-message-input"
      disabled={disabled}
      lang="pt-BR"
      name="messageBody"
      onChange={onChange}
      placeholder={isEditing ? "Editar mensagem..." : "Send Message..."}
      spellCheck
      type="text"
      value={value}
    />
  );
}
