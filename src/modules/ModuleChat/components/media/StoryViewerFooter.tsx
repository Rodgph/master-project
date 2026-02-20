import type { FormEvent, RefObject } from "react";
import { StoryViewerAttachButton } from "../buttons/StoryViewerAttachButton";
import { StoryViewerSendButton } from "../buttons/StoryViewerSendButton";
import { StoryViewerVoiceButton } from "../buttons/StoryViewerVoiceButton";
import "./StoryViewerFooter.css";

type StoryViewerFooterProps = {
  attachmentInputRef: RefObject<HTMLInputElement | null>;
  canReplyToStory: boolean;
  isSendingReply: boolean;
  isVoiceButtonActive: boolean;
  onAttachmentChange: () => void;
  onChangeReplyInput: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  openAttachmentPicker: () => void;
  setIsVoiceButtonActive: (isActive: boolean) => void;
  storyReplyInput: string;
};

export function StoryViewerFooter({
  attachmentInputRef,
  canReplyToStory,
  isSendingReply,
  isVoiceButtonActive,
  onAttachmentChange,
  onChangeReplyInput,
  onSubmit,
  openAttachmentPicker,
  setIsVoiceButtonActive,
  storyReplyInput,
}: StoryViewerFooterProps) {
  return (
    <form className="story-viewer-footer" onSubmit={onSubmit}>
      <StoryViewerAttachButton onClick={openAttachmentPicker} />
      <input
        className="story-viewer-footer-input"
        disabled={!canReplyToStory || isSendingReply}
        onChange={(event) => onChangeReplyInput(event.target.value)}
        placeholder={canReplyToStory ? "Responder ao story..." : "Seu proprio story"}
        type="text"
        value={storyReplyInput}
      />
      <StoryViewerSendButton disabled={!canReplyToStory || isSendingReply || !storyReplyInput.trim()} />
      <StoryViewerVoiceButton
        isActive={isVoiceButtonActive}
        onPressEnd={() => setIsVoiceButtonActive(false)}
        onPressStart={() => setIsVoiceButtonActive(true)}
      />
      <input
        accept="image/*,video/*,audio/*"
        className="story-viewer-footer-attachment-input"
        onChange={onAttachmentChange}
        ref={attachmentInputRef}
        type="file"
      />
    </form>
  );
}


