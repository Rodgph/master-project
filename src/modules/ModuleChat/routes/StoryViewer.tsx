import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BsEmojiSmile, BsMic, BsSend } from "react-icons/bs";
import { IoClose } from "react-icons/io5";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { EdgeBackButton } from "../Components/EdgeBackButton";
import { sendConversationMessage } from "../auth/directMessageService";
import { getLoggedUser } from "../auth/loggedUser";
import { getProfilesVisualByIds } from "../auth/profileService";
import { listActiveStoriesByProfile, type ActiveStoryItem } from "../auth/storyService";
import { usePauseAnimatedMedia } from "../hooks/usePauseAnimatedMedia";
import "./StoryViewer.css";

type StoryViewerState = {
  feedProfileIds?: string[];
  initialStoryIndex?: number;
};

const STORY_DEFAULT_DURATION_MS = 7000;
const STORY_PROGRESS_TICK_MS = 60;
const STORY_SYNC_INTERVAL_MS = 3000;

function getUniqueProfileFeed(profileId: string, inputProfileIds?: string[]) {
  const ids = [profileId, ...(inputProfileIds ?? [])].map((value) => value.trim()).filter(Boolean);
  return Array.from(new Set(ids));
}

export function StoryViewer() {
  const { profileId: profileIdParam } = useParams<{ profileId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const loggedUserId = useMemo(() => getLoggedUser()?.id ?? null, []);
  const isPauseAnimatedMediaEnabled = usePauseAnimatedMedia();
  const viewerState = (location.state as StoryViewerState | null) ?? null;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const requestedStoryIndexRef = useRef<number | null>(null);

  const profileId = profileIdParam?.trim() ?? "";
  const feedProfileIds = useMemo(
    () => getUniqueProfileFeed(profileId, viewerState?.feedProfileIds),
    [profileId, viewerState?.feedProfileIds],
  );

  const [stories, setStories] = useState<ActiveStoryItem[]>([]);
  const [profileName, setProfileName] = useState("user");
  const [profileAvatarUrl, setProfileAvatarUrl] = useState("");
  const [currentStoryIndex, setCurrentStoryIndex] = useState(0);
  const [currentStoryProgress, setCurrentStoryProgress] = useState(0);
  const [messageInput, setMessageInput] = useState("");
  const [messageFeedback, setMessageFeedback] = useState("");
  const [isSendingMessage, setIsSendingMessage] = useState(false);

  const activeStory = stories[currentStoryIndex] ?? null;
  const isAnimatedStoryPaused =
    isPauseAnimatedMediaEnabled &&
    (activeStory?.mediaType === "video" || activeStory?.mediaType === "gif");
  const isVideoStory = activeStory?.mediaType === "video" && !isPauseAnimatedMediaEnabled;

  const openProfileStoryFromFeed = useCallback(
    (direction: "next" | "previous") => {
      const currentFeedIndex = feedProfileIds.indexOf(profileId);

      if (currentFeedIndex < 0) {
        navigate("/", { replace: true });
        return;
      }

      const nextFeedIndex =
        direction === "next" ? currentFeedIndex + 1 : currentFeedIndex - 1;
      const nextProfileId = feedProfileIds[nextFeedIndex];

      if (!nextProfileId) {
        navigate("/", { replace: true });
        return;
      }

      navigate(`/story/view/${nextProfileId}`, {
        replace: true,
        state: {
          feedProfileIds,
        } satisfies StoryViewerState,
      });
    },
    [feedProfileIds, navigate, profileId],
  );

  const openNextStory = useCallback(() => {
    if (stories.length === 0) {
      navigate("/", { replace: true });
      return;
    }

    if (currentStoryIndex < stories.length - 1) {
      setCurrentStoryIndex((index) => index + 1);
      setCurrentStoryProgress(0);
      return;
    }

    openProfileStoryFromFeed("next");
  }, [currentStoryIndex, navigate, openProfileStoryFromFeed, stories.length]);

  const openPreviousStory = useCallback(() => {
    if (stories.length === 0) {
      return;
    }

    if (currentStoryProgress > 0.15) {
      setCurrentStoryProgress(0);
      if (videoRef.current) {
        videoRef.current.currentTime = 0;
      }
      return;
    }

    if (currentStoryIndex > 0) {
      setCurrentStoryIndex((index) => index - 1);
      setCurrentStoryProgress(0);
      return;
    }

    openProfileStoryFromFeed("previous");
  }, [currentStoryIndex, currentStoryProgress, openProfileStoryFromFeed, stories.length]);

  const syncStories = useCallback(async () => {
    if (!profileId) {
      setStories([]);
      return;
    }

    const [activeStories, profiles] = await Promise.all([
      listActiveStoriesByProfile(profileId),
      getProfilesVisualByIds([profileId]),
    ]);

    setStories(activeStories);
    setCurrentStoryIndex((index) => {
      if (activeStories.length === 0) {
        return 0;
      }

      const requestedStoryIndex = requestedStoryIndexRef.current;

      if (requestedStoryIndex !== null) {
        requestedStoryIndexRef.current = null;
        return Math.min(requestedStoryIndex, activeStories.length - 1);
      }

      return Math.min(index, activeStories.length - 1);
    });
    setCurrentStoryProgress(0);

    const profile = profiles[0];
    setProfileName(profile?.userName ?? "user");
    setProfileAvatarUrl(profile?.avatarUrl ?? "");

    if (activeStories.length === 0) {
      openProfileStoryFromFeed("next");
    }
  }, [openProfileStoryFromFeed, profileId]);

  useEffect(() => {
    const rawInitialStoryIndex = viewerState?.initialStoryIndex;

    if (
      typeof rawInitialStoryIndex === "number" &&
      Number.isFinite(rawInitialStoryIndex) &&
      rawInitialStoryIndex >= 0
    ) {
      requestedStoryIndexRef.current = Math.floor(rawInitialStoryIndex);
      return;
    }

    requestedStoryIndexRef.current = null;
  }, [profileId, viewerState?.initialStoryIndex]);

  useEffect(() => {
    if (!profileId) {
      setStories([]);
      return;
    }

    let isCancelled = false;

    syncStories().catch(() => {
      if (!isCancelled) {
        setStories([]);
        navigate("/", { replace: true });
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [navigate, profileId, syncStories]);

  useEffect(() => {
    if (!profileId) {
      return;
    }

    const syncInterval = window.setInterval(() => {
      void syncStories().catch(() => {
        // Keep current state if periodic sync fails.
      });
    }, STORY_SYNC_INTERVAL_MS);

    return () => {
      window.clearInterval(syncInterval);
    };
  }, [profileId, syncStories]);

  useEffect(() => {
    if (!activeStory || isVideoStory) {
      return;
    }

    const timer = window.setInterval(() => {
      setCurrentStoryProgress((progress) => {
        const nextProgress = progress + STORY_PROGRESS_TICK_MS / STORY_DEFAULT_DURATION_MS;

        if (nextProgress >= 1) {
          window.setTimeout(() => {
            openNextStory();
          }, 0);
          return 1;
        }

        return nextProgress;
      });
    }, STORY_PROGRESS_TICK_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [activeStory, isVideoStory, openNextStory]);

  useEffect(() => {
    setCurrentStoryProgress(0);

    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      void videoRef.current.play().catch(() => {
        // Ignore play lock in some runtimes.
      });
    }
  }, [currentStoryIndex, profileId]);

  if (!loggedUserId) {
    return <Navigate replace to="/login" />;
  }

  if (!profileId) {
    return <Navigate replace to="/" />;
  }

  async function handleSendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const messageBody = messageInput.trim();

    if (!messageBody || !profileId || !loggedUserId || isSendingMessage) {
      return;
    }

    if (profileId === loggedUserId) {
      setMessageFeedback("Nao da para enviar mensagem para seu proprio story.");
      return;
    }

    setIsSendingMessage(true);
    setMessageFeedback("");

    try {
      await sendConversationMessage({
        body: messageBody,
        recipientProfileId: profileId,
        senderProfileId: loggedUserId,
      });
      setMessageInput("");
      setMessageFeedback("");
    } catch (error) {
      setMessageFeedback(error instanceof Error ? error.message : "Falha ao enviar mensagem.");
    } finally {
      setIsSendingMessage(false);
    }
  }

  function closeStoryViewer() {
    navigate("/");
  }

  return (
    <main className="story-viewer-page">
      <EdgeBackButton ariaLabel="Voltar" enableEscape={false} fallbackPath="/" />
      <section className="story-viewer-surface">
        <div className="story-viewer-top-overlay">
          <div className="story-viewer-progress-row">
            {stories.map((story, index) => (
              <span className="story-viewer-progress-track" key={story.id}>
                <span
                  className="story-viewer-progress-fill"
                  style={{
                    width:
                      index < currentStoryIndex
                        ? "100%"
                        : index === currentStoryIndex
                          ? `${Math.min(100, Math.max(0, currentStoryProgress * 100))}%`
                          : "0%",
                  }}
                />
              </span>
            ))}
          </div>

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
            </div>

            <button
              className="story-viewer-close-button"
              onClick={closeStoryViewer}
              type="button"
            >
              <IoClose size={18} />
            </button>
          </div>
        </div>

        <div className="story-viewer-media-stage">
          {activeStory?.mediaType === "video" && !isPauseAnimatedMediaEnabled ? (
            <video
              autoPlay
              className="story-viewer-media"
              loop={false}
              muted={false}
              onEnded={openNextStory}
              onTimeUpdate={(event) => {
                const target = event.currentTarget;
                const duration = Number.isFinite(target.duration) && target.duration > 0 ? target.duration : 0;

                if (duration <= 0) {
                  return;
                }

                const progress = target.currentTime / duration;
                setCurrentStoryProgress(Math.min(1, Math.max(0, progress)));
              }}
              playsInline
              ref={videoRef}
              src={activeStory.mediaUrl}
            />
          ) : null}

          {activeStory &&
          activeStory.mediaType !== "video" &&
          activeStory.mediaType !== "text" &&
          !(isPauseAnimatedMediaEnabled && activeStory.mediaType === "gif") ? (
            <img alt="Story" className="story-viewer-media" src={activeStory.mediaUrl} />
          ) : null}

          {isAnimatedStoryPaused ? (
            <div className="story-viewer-text-story" style={{ backgroundColor: "#101010" }}>
              <p className="story-viewer-text-story-content">Video/GIF pausado nas configuracoes.</p>
            </div>
          ) : null}

          {activeStory?.mediaType === "text" ? (
            <div
              className="story-viewer-text-story"
              style={{ backgroundColor: activeStory.backgroundColor || "#101010" }}
            >
              <p className="story-viewer-text-story-content">{activeStory.textOverlay}</p>
            </div>
          ) : null}

          {activeStory?.textOverlay &&
          activeStory.mediaType !== "text" ? (
            <p className="story-viewer-caption">{activeStory.textOverlay}</p>
          ) : null}
        </div>

        <button
          aria-label="Story anterior"
          className="story-viewer-nav-zone story-viewer-nav-zone--left"
          onClick={openPreviousStory}
          type="button"
        />
        <button
          aria-label="Proximo story"
          className="story-viewer-nav-zone story-viewer-nav-zone--right"
          onClick={openNextStory}
          type="button"
        />

        <form className="story-viewer-message-bar" onSubmit={handleSendMessage}>
          <input
            className="story-viewer-message-input"
            name="storyReply"
            onChange={(event) => setMessageInput(event.target.value)}
            placeholder="Send message"
            type="text"
            value={messageInput}
          />
          <button className="story-viewer-message-icon-button" disabled={isSendingMessage} type="submit">
            <BsSend size={14} />
          </button>
          <button className="story-viewer-message-icon-button" type="button">
            <BsEmojiSmile size={14} />
          </button>
          <button className="story-viewer-message-icon-button" type="button">
            <BsMic size={14} />
          </button>
        </form>

        {messageFeedback ? <p className="story-viewer-feedback">{messageFeedback}</p> : null}
      </section>
    </main>
  );
}
