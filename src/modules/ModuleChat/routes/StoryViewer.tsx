import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { EdgeBackButton } from "../components/layout/EdgeBackButton";
import { StoryViewerFooter } from "../components/media/StoryViewerFooter";
import { StoryViewerHeader } from "../components/media/StoryViewerHeader";
import { StoryViewerNavButton } from "../components/buttons/StoryViewerNavButton";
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
const STORY_REPLY_PREFIX = "[Resposta de story]";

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
  const surfaceRef = useRef<HTMLElement | null>(null);
  const requestedStoryIndexRef = useRef<number | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);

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
  const [isPointerHoldPaused, setIsPointerHoldPaused] = useState(false);
  const [isSpaceHoldPaused, setIsSpaceHoldPaused] = useState(false);
  const [isButtonHoldPaused, setIsButtonHoldPaused] = useState(false);
  const [storyVolume, setStoryVolume] = useState(1);
  const [showVolumeIndicator, setShowVolumeIndicator] = useState(false);
  const [storyReplyInput, setStoryReplyInput] = useState("");
  const [replyFeedback, setReplyFeedback] = useState("");
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [isVoiceButtonActive, setIsVoiceButtonActive] = useState(false);
  const lastNonZeroVolumeRef = useRef(1);
  const volumeIndicatorTimeoutRef = useRef<number | null>(null);

  const activeStory = stories[currentStoryIndex] ?? null;
  const canReplyToStory = Boolean(loggedUserId && profileId && loggedUserId !== profileId);
  const isAnimatedStoryPaused =
    isPauseAnimatedMediaEnabled &&
    (activeStory?.mediaType === "video" || activeStory?.mediaType === "gif");
  const isVideoStory = activeStory?.mediaType === "video" && !isPauseAnimatedMediaEnabled;
  const isStoryPausedByHold = isPointerHoldPaused || isSpaceHoldPaused || isButtonHoldPaused;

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
    if (!activeStory || isVideoStory || isStoryPausedByHold) {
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
  }, [activeStory, isStoryPausedByHold, isVideoStory, openNextStory]);

  useEffect(() => {
    setCurrentStoryProgress(0);

    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      void videoRef.current.play().catch(() => {
        // Ignore play lock in some runtimes.
      });
    }
  }, [currentStoryIndex, profileId]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space") {
        return;
      }

      const target = event.target as HTMLElement | null;

      if (
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable
      ) {
        return;
      }

      event.preventDefault();
      setIsSpaceHoldPaused(true);
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        event.preventDefault();
        setIsSpaceHoldPaused(false);
      }
    };

    const handleBlur = () => {
      setIsSpaceHoldPaused(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, []);

  useEffect(() => {
    const videoElement = videoRef.current;

    if (!videoElement) {
      return;
    }

    videoElement.volume = Math.max(0, Math.min(1, storyVolume));
    videoElement.muted = storyVolume <= 0.001;
  }, [storyVolume, currentStoryIndex, isVideoStory]);

  useEffect(() => {
    const videoElement = videoRef.current;

    if (!videoElement || !isVideoStory) {
      return;
    }

    if (isStoryPausedByHold) {
      videoElement.pause();
      return;
    }

    void videoElement.play().catch(() => {
      // ignore autoplay/gesture restrictions
    });
  }, [currentStoryIndex, isStoryPausedByHold, isVideoStory]);

  const adjustStoryVolume = useCallback((delta: number) => {
    setShowVolumeIndicator(true);
    if (volumeIndicatorTimeoutRef.current !== null) {
      window.clearTimeout(volumeIndicatorTimeoutRef.current);
    }
    volumeIndicatorTimeoutRef.current = window.setTimeout(() => {
      setShowVolumeIndicator(false);
      volumeIndicatorTimeoutRef.current = null;
    }, 900);

    setStoryVolume((currentVolume) => {
      const nextVolume = Math.max(0, Math.min(1, currentVolume + delta));
      if (nextVolume > 0.001) {
        lastNonZeroVolumeRef.current = nextVolume;
      }
      return Number(nextVolume.toFixed(2));
    });
  }, []);

  function toggleMuteStory() {
    setShowVolumeIndicator(true);
    if (volumeIndicatorTimeoutRef.current !== null) {
      window.clearTimeout(volumeIndicatorTimeoutRef.current);
    }
    volumeIndicatorTimeoutRef.current = window.setTimeout(() => {
      setShowVolumeIndicator(false);
      volumeIndicatorTimeoutRef.current = null;
    }, 900);

    setStoryVolume((currentVolume) => {
      if (currentVolume <= 0.001) {
        const restoredVolume = Math.max(0.05, Math.min(1, lastNonZeroVolumeRef.current || 1));
        return Number(restoredVolume.toFixed(2));
      }

      lastNonZeroVolumeRef.current = currentVolume;
      return 0;
    });
  }

  useEffect(() => {
    const surfaceElement = surfaceRef.current;

    if (!surfaceElement) {
      return;
    }

    const handleNativeWheel = (event: WheelEvent) => {
      const target = event.target as HTMLElement | null;

      if (
        target?.closest(".story-viewer-close-button") ||
        target?.closest(".story-viewer-hold-button") ||
        target?.closest(".story-viewer-volume-controls") ||
        target?.closest(".story-viewer-footer")
      ) {
        return;
      }

      event.preventDefault();
      const direction = event.deltaY > 0 ? -0.05 : 0.05;
      adjustStoryVolume(direction);
    };

    surfaceElement.addEventListener("wheel", handleNativeWheel, { passive: false });

    return () => {
      surfaceElement.removeEventListener("wheel", handleNativeWheel);
    };
  }, [adjustStoryVolume]);

  useEffect(() => {
    return () => {
      if (volumeIndicatorTimeoutRef.current !== null) {
        window.clearTimeout(volumeIndicatorTimeoutRef.current);
      }
    };
  }, []);

  function handleSurfacePointerDownCapture(event: React.PointerEvent<HTMLElement>) {
    if (event["button"] !== 0) {
      return;
    }

    const target = event.target as HTMLElement | null;

    if (
      target?.closest(".story-viewer-close-button") ||
      target?.closest(".story-viewer-hold-button") ||
      target?.closest(".story-viewer-volume-controls") ||
      target?.closest(".story-viewer-footer")
    ) {
      return;
    }

    setIsPointerHoldPaused(true);
  }

  function handleSurfacePointerUpCapture() {
    setIsPointerHoldPaused(false);
  }

  if (!loggedUserId) {
    return <Navigate replace to="/login" />;
  }

  if (!profileId) {
    return <Navigate replace to="/" />;
  }

  function closeStoryViewer() {
    navigate("/");
  }

  function openAttachmentPicker() {
    attachmentInputRef.current?.click();
  }

  async function handleStoryReplySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canReplyToStory || !loggedUserId || !profileId || isSendingReply) {
      if (!canReplyToStory) {
        setReplyFeedback("Nao e possivel responder ao proprio story.");
      }
      return;
    }

    const messageBody = storyReplyInput.trim();

    if (!messageBody) {
      return;
    }

    setIsSendingReply(true);
    setReplyFeedback("");

    const storyMediaType = activeStory?.mediaType;
    const storyMediaUrl =
      typeof activeStory?.mediaUrl === "string" ? activeStory.mediaUrl.trim() : "";
    const canAttachStoryMedia =
      (storyMediaType === "image" || storyMediaType === "gif" || storyMediaType === "video") &&
      Boolean(storyMediaUrl);

    try {
      await sendConversationMessage({
        body: `${STORY_REPLY_PREFIX} ${messageBody}`,
        mediaUrl: canAttachStoryMedia ? storyMediaUrl : null,
        messageType: canAttachStoryMedia ? storyMediaType : "text",
        recipientProfileId: profileId,
        senderProfileId: loggedUserId,
      });
      setStoryReplyInput("");
      setReplyFeedback("Resposta enviada.");
    } catch (error) {
      setReplyFeedback(error instanceof Error ? error.message : "Falha ao enviar resposta.");
    } finally {
      setIsSendingReply(false);
    }
  }

  return (
    <main className="story-viewer-page">
      <EdgeBackButton ariaLabel="Voltar" enableEscape={false} fallbackPath="/" />
      <section
        className="story-viewer-surface"
        onPointerDownCapture={handleSurfacePointerDownCapture}
        onPointerUpCapture={handleSurfacePointerUpCapture}
        onPointerCancelCapture={handleSurfacePointerUpCapture}
        onPointerLeave={handleSurfacePointerUpCapture}
        ref={surfaceRef}
      >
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
          <StoryViewerHeader
            closeStoryViewer={closeStoryViewer}
            isStoryPausedByHold={isStoryPausedByHold}
            profileAvatarUrl={profileAvatarUrl}
            profileName={profileName}
            setIsButtonHoldPaused={setIsButtonHoldPaused}
            showVolumeIndicator={showVolumeIndicator}
            storyVolume={storyVolume}
            toggleMuteStory={toggleMuteStory}
          />
        </div>

        <div className="story-viewer-media-stage">
          {activeStory?.mediaType === "video" && !isPauseAnimatedMediaEnabled ? (
            <video
              autoPlay
              className="story-viewer-media"
              loop={false}
              muted={storyVolume <= 0.001}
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
        <StoryViewerNavButton ariaLabel="Story anterior" direction="left" onClick={openPreviousStory} />
        <StoryViewerNavButton ariaLabel="Proximo story" direction="right" onClick={openNextStory} />
        <StoryViewerFooter
          attachmentInputRef={attachmentInputRef}
          canReplyToStory={canReplyToStory}
          isSendingReply={isSendingReply}
          isVoiceButtonActive={isVoiceButtonActive}
          onAttachmentChange={() => {
            if (attachmentInputRef.current) {
              attachmentInputRef.current.value = "";
            }
          }}
          onChangeReplyInput={setStoryReplyInput}
          onSubmit={handleStoryReplySubmit}
          openAttachmentPicker={openAttachmentPicker}
          setIsVoiceButtonActive={setIsVoiceButtonActive}
          storyReplyInput={storyReplyInput}
        />
        {replyFeedback ? <p className="story-viewer-footer-feedback">{replyFeedback}</p> : null}
      </section>
    </main>
  );
}



