import { StoryViewerCloseButton } from "../buttons/StoryViewerCloseButton";
import { StoryViewerHoldButton } from "../buttons/StoryViewerHoldButton";
import { StoryViewerMuteButton } from "../buttons/StoryViewerMuteButton";
import "./StoryViewerHeader.css";

type StoryViewerHeaderProps = {
  closeStoryViewer: () => void;
  isStoryPausedByHold: boolean;
  profileAvatarUrl: string;
  profileName: string;
  setIsButtonHoldPaused: (isPaused: boolean) => void;
  showVolumeIndicator: boolean;
  storyVolume: number;
  toggleMuteStory: () => void;
};

export function StoryViewerHeader({
  closeStoryViewer,
  isStoryPausedByHold,
  profileAvatarUrl,
  profileName,
  setIsButtonHoldPaused,
  showVolumeIndicator,
  storyVolume,
  toggleMuteStory,
}: StoryViewerHeaderProps) {
  return (
    <div className="story-viewer-header-row">
      <div className="story-viewer-profile-meta">
        <span className="story-viewer-profile-avatar">
          {profileAvatarUrl ? (
            <img
              alt={`Avatar de @${profileName}`}
              className="story-viewer-profile-avatar-image"
              src={profileAvatarUrl}
            />
          ) : (
            profileName.slice(0, 2).toUpperCase()
          )}
        </span>
        <strong className="story-viewer-profile-name">@{profileName}</strong>
        <div className="story-viewer-header-actions">
          <StoryViewerHoldButton
            isActive={isStoryPausedByHold}
            onHoldEnd={() => setIsButtonHoldPaused(false)}
            onHoldStart={() => setIsButtonHoldPaused(true)}
          />

          <div className="story-viewer-volume-controls">
            <StoryViewerMuteButton onClick={toggleMuteStory} />
            <span
              className={`story-viewer-volume-indicator-row${showVolumeIndicator ? " is-visible" : ""}`}
            >
              <span className="story-viewer-volume-indicator-track">
                <span
                  className="story-viewer-volume-indicator-fill"
                  style={{ width: `${Math.round(storyVolume * 100)}%` }}
                />
              </span>
            </span>
          </div>

          <StoryViewerCloseButton onClick={closeStoryViewer} />
        </div>
      </div>
    </div>
  );
}


