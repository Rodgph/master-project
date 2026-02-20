import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { BiHide, BiShow } from "react-icons/bi";
import { BsArrowsMove } from "react-icons/bs";
import { FiVolume2, FiVolumeX } from "react-icons/fi";
import { GoGear } from "react-icons/go";
import { IoClose } from "react-icons/io5";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { EdgeBackButton } from "../components/layout/EdgeBackButton";
import { RouteFooter } from "../components/layout/RouteFooter";
import { RouteHeader } from "../components/layout/RouteHeader";
import { RouteButton } from "../components/buttons/RouteButton";
import { sendConversationMessage } from "../auth/directMessageService";
import { getLoggedUser } from "../auth/loggedUser";
import {
  listFollowerProfiles,
  listFollowingProfiles,
  getProfileByIdOrUserName,
  type ProfileViewResult,
  type SearchProfileResult,
} from "../auth/profileService";
import { listActiveStoriesByProfile } from "../auth/storyService";
import { usePauseAnimatedMedia } from "../hooks/usePauseAnimatedMedia";
import { getSupabaseClient } from "../../../lib/supabase";
import "./ViewProfileInChat.css";

type ViewProfileState = {
  userName?: string;
  chat?: {
    avatarText: string;
    id: string;
    lastHourMessage: string;
    lastMessage: string;
    user: string;
  };
};

type ProfileCounters = {
  followers: number;
  following: number;
  posts: number;
};

type UsersOverlayMode = "followers" | "following";

const INITIAL_COUNTERS: ProfileCounters = {
  followers: 0,
  following: 0,
  posts: 0,
};

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim(),
  );
}

function formatCount(value: number) {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }

  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  }

  return String(value);
}

async function loadProfileCounters(profileId: string) {
  const supabase = getSupabaseClient();

  const [
    sentMessagesResult,
    followersResult,
    followingResult,
  ] = await Promise.all([
    supabase
      .from("direct_messages")
      .select("id", { count: "exact", head: true })
      .eq("sender_profile_id", profileId),
    supabase
      .from("profile_follows")
      .select("follower_profile_id", { count: "exact", head: true })
      .eq("following_profile_id", profileId),
    supabase
      .from("profile_follows")
      .select("following_profile_id", { count: "exact", head: true })
      .eq("follower_profile_id", profileId),
  ]);

  if (sentMessagesResult.error) {
    throw new Error(sentMessagesResult.error.message);
  }

  if (followersResult.error) {
    throw new Error(followersResult.error.message);
  }

  if (followingResult.error) {
    throw new Error(followingResult.error.message);
  }

  return {
    followers: followersResult.count ?? 0,
    following: followingResult.count ?? 0,
    posts: sentMessagesResult.count ?? 0,
  } as ProfileCounters;
}

export function ViewProfileInChat() {
  const navigate = useNavigate();
  const { chatId } = useParams<{ chatId: string }>();
  const location = useLocation();
  const state = location.state as ViewProfileState | null;
  const loggedUserId = useMemo(() => getLoggedUser()?.id ?? null, []);
  const isPauseAnimatedMediaEnabled = usePauseAnimatedMedia();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [profile, setProfile] = useState<ProfileViewResult | null>(null);
  const [profileCounters, setProfileCounters] = useState<ProfileCounters>(INITIAL_COUNTERS);
  const [messageInput, setMessageInput] = useState("");
  const [messageError, setMessageError] = useState<string | null>(null);
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(true);
  const [isVideoVisible, setIsVideoVisible] = useState(true);
  const [isCountersRealtimeSubscribed, setIsCountersRealtimeSubscribed] = useState(false);
  const [storyIndicatorsCount, setStoryIndicatorsCount] = useState(0);
  const [isUsersOverlayOpen, setIsUsersOverlayOpen] = useState(false);
  const [isUsersOverlayLoading, setIsUsersOverlayLoading] = useState(false);
  const [usersOverlayMode, setUsersOverlayMode] = useState<UsersOverlayMode>("following");
  const [usersOverlayError, setUsersOverlayError] = useState<string | null>(null);
  const [usersOverlayItems, setUsersOverlayItems] = useState<SearchProfileResult[]>([]);

  const recipientProfileId = useMemo(() => {
    if (profile?.id) {
      return profile.id;
    }

    const stateChatId = state?.chat?.id?.trim();
    if (stateChatId && isUuid(stateChatId)) {
      return stateChatId;
    }

    const paramChatId = chatId?.trim();
    if (paramChatId && isUuid(paramChatId)) {
      return paramChatId;
    }

    return null;
  }, [chatId, profile?.id, state?.chat?.id]);

  useEffect(() => {
    let isCancelled = false;

    async function syncProfile() {
      const nextProfile = await getProfileByIdOrUserName({
        id: state?.chat?.id ?? chatId ?? null,
        userName: state?.chat?.user ?? state?.userName ?? null,
      });

      if (!isCancelled) {
        setProfile(nextProfile);
      }
    }

    syncProfile().catch(() => {
      if (!isCancelled) {
        setProfile(null);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [chatId, state?.chat?.id, state?.chat?.user, state?.userName]);

  const refreshProfileCounters = useCallback(async () => {
    if (!recipientProfileId) {
      setProfileCounters(INITIAL_COUNTERS);
      return;
    }

    try {
      const nextCounters = await loadProfileCounters(recipientProfileId);
      setProfileCounters(nextCounters);
    } catch {
      setProfileCounters(INITIAL_COUNTERS);
    }
  }, [recipientProfileId]);

  useEffect(() => {
    if (!recipientProfileId) {
      setProfileCounters(INITIAL_COUNTERS);
      return;
    }

    void refreshProfileCounters();
  }, [recipientProfileId, refreshProfileCounters]);

  useEffect(() => {
    if (!recipientProfileId) {
      setIsCountersRealtimeSubscribed(false);
      return;
    }

    const supabase = getSupabaseClient();
    const realtimeByChannel = {
      followers: false,
      following: false,
      posts: false,
    };

    function updateRealtimeStatus(channelKey: keyof typeof realtimeByChannel, status: string) {
      realtimeByChannel[channelKey] = status === "SUBSCRIBED";
      setIsCountersRealtimeSubscribed(
        realtimeByChannel.posts || realtimeByChannel.followers || realtimeByChannel.following,
      );
    }

    const postsChannel = supabase
      .channel(`view_profile_posts:${recipientProfileId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          filter: `sender_profile_id=eq.${recipientProfileId}`,
          schema: "public",
          table: "direct_messages",
        },
        () => {
          void refreshProfileCounters();
        },
      )
      .subscribe((status) => {
        updateRealtimeStatus("posts", status);
      });

    const followersChannel = supabase
      .channel(`view_profile_followers:${recipientProfileId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          filter: `following_profile_id=eq.${recipientProfileId}`,
          schema: "public",
          table: "profile_follows",
        },
        () => {
          void refreshProfileCounters();
        },
      )
      .subscribe((status) => {
        updateRealtimeStatus("followers", status);
      });

    const followingChannel = supabase
      .channel(`view_profile_following:${recipientProfileId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          filter: `follower_profile_id=eq.${recipientProfileId}`,
          schema: "public",
          table: "profile_follows",
        },
        () => {
          void refreshProfileCounters();
        },
      )
      .subscribe((status) => {
        updateRealtimeStatus("following", status);
      });

    return () => {
      setIsCountersRealtimeSubscribed(false);
      void supabase.removeChannel(postsChannel);
      void supabase.removeChannel(followersChannel);
      void supabase.removeChannel(followingChannel);
    };
  }, [recipientProfileId, refreshProfileCounters]);

  useEffect(() => {
    if (!recipientProfileId || isCountersRealtimeSubscribed) {
      return;
    }

    const pollInterval = window.setInterval(() => {
      void refreshProfileCounters();
    }, 1200);

    return () => {
      window.clearInterval(pollInterval);
    };
  }, [isCountersRealtimeSubscribed, recipientProfileId, refreshProfileCounters]);

  useEffect(() => {
    if (!recipientProfileId) {
      setStoryIndicatorsCount(0);
      return;
    }

    const profileId = recipientProfileId;
    let isCancelled = false;

    async function syncStoryIndicators() {
      try {
        const activeStories = await listActiveStoriesByProfile(profileId);

        if (!isCancelled) {
          setStoryIndicatorsCount(activeStories.length);
        }
      } catch {
        if (!isCancelled) {
          setStoryIndicatorsCount(0);
        }
      }
    }

    void syncStoryIndicators();

    const syncInterval = window.setInterval(() => {
      void syncStoryIndicators();
    }, 3000);

    return () => {
      isCancelled = true;
      window.clearInterval(syncInterval);
    };
  }, [recipientProfileId]);

  const userName = profile?.userName ?? state?.chat?.user ?? state?.userName ?? chatId ?? "user";
  const bio = profile?.bio || "Bio goes here";
  const avatarUrl = profile?.avatarUrl ?? "";
  const bannerType = profile?.bannerType ?? null;
  const bannerValue = profile?.bannerValue ?? "";
  const isAnimatedBannerPaused =
    isPauseAnimatedMediaEnabled && (bannerType === "video" || bannerType === "gif");

  async function handleSendMessage() {
    const messageBody = messageInput.trim();

    if (!messageBody || !loggedUserId || !recipientProfileId || isSendingMessage) {
      return;
    }

    setIsSendingMessage(true);
    setMessageError(null);

    try {
      await sendConversationMessage({
        body: messageBody,
        recipientProfileId,
        senderProfileId: loggedUserId,
      });

      setMessageInput("");
    } catch (error) {
      setMessageError(error instanceof Error ? error.message : "Falha ao enviar mensagem.");
    } finally {
      setIsSendingMessage(false);
    }
  }

  function handleMessageInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") {
      return;
    }

    event.preventDefault();
    void handleSendMessage();
  }

  function toggleVideoVisibility() {
    setIsVideoVisible((currentState) => !currentState);
  }

  function toggleVideoSound() {
    if (!videoRef.current || isPauseAnimatedMediaEnabled) {
      return;
    }

    const nextMutedState = !videoRef.current.muted;
    videoRef.current.muted = nextMutedState;
    setIsVideoMuted(nextMutedState);
  }

  function openStoryAtIndex(index: number) {
    if (!recipientProfileId || storyIndicatorsCount === 0) {
      return;
    }

    const safeIndex = Math.min(Math.max(index, 0), storyIndicatorsCount - 1);
    navigate(`/story/view/${recipientProfileId}`, {
      state: {
        initialStoryIndex: safeIndex,
      },
    });
  }

  async function openUsersOverlay(mode: UsersOverlayMode) {
    if (!recipientProfileId) {
      return;
    }

    setUsersOverlayMode(mode);
    setIsUsersOverlayOpen(true);
    setIsUsersOverlayLoading(true);
    setUsersOverlayError(null);

    try {
      const profiles =
        mode === "followers"
          ? await listFollowerProfiles(recipientProfileId, { limit: 300 })
          : await listFollowingProfiles(recipientProfileId, { limit: 300 });
      setUsersOverlayItems(profiles);
    } catch (error) {
      setUsersOverlayItems([]);
      setUsersOverlayError(error instanceof Error ? error.message : "Falha ao carregar usuarios.");
    } finally {
      setIsUsersOverlayLoading(false);
    }
  }

  function closeUsersOverlay() {
    setIsUsersOverlayOpen(false);
  }

  function openSelectedUserProfile(profileItem: SearchProfileResult) {
    closeUsersOverlay();

    navigate(`/view-profile-in-chat/${profileItem.id}`, {
      state: {
        chat: {
          avatarText: profileItem.username.slice(0, 2).toUpperCase(),
          id: profileItem.id,
          lastHourMessage: "--:--",
          lastMessage: "Conversa iniciada",
          user: profileItem.username,
        },
        userName: profileItem.username,
      },
    });
  }

  useEffect(() => {
    if (!isUsersOverlayOpen) {
      return;
    }

    function closeWithEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        closeUsersOverlay();
      }
    }

    window.addEventListener("keydown", closeWithEscape);

    return () => {
      window.removeEventListener("keydown", closeWithEscape);
    };
  }, [isUsersOverlayOpen]);

  return (
    <main
      className="view-profile-page"
      style={{
        overflow: "hidden",
        position: "relative",
      }}
    >
      <EdgeBackButton ariaLabel="Voltar" enableEscape={false} fallbackPath="/" />
      {bannerType && bannerValue && isVideoVisible && !isAnimatedBannerPaused ? (
        <div
          aria-hidden="true"
          style={{
            borderRadius: "20px",
            inset: 0,
            overflow: "hidden",
            pointerEvents: "none",
            position: "absolute",
            zIndex: 0,
          }}
        >
          {bannerType === "video" ? (
            <video
              ref={videoRef}
              autoPlay
              loop
              muted={isVideoMuted}
              playsInline
              src={bannerValue}
              style={{
                height: "100%",
                objectFit: "cover",
                width: "100%",
              }}
            />
          ) : bannerType === "color" ? (
            <div
              style={{
                backgroundColor: bannerValue,
                height: "100%",
                width: "100%",
              }}
            />
          ) : (
            <img
              alt=""
              src={bannerValue}
              style={{
                height: "100%",
                objectFit: "cover",
                width: "100%",
              }}
            />
          )}
        </div>
      ) : null}

      <div
        style={{
          width: "100%",
          zIndex: 1,
        }}
      >
        <div className="view-profile-top">
          <div className="ChatCurrentStoryUser">
            {Array.from({ length: storyIndicatorsCount }).map((_, index) => (
              <RouteButton
                aria-label={`Abrir story ${index + 1}`}
                className="ChatCurrentStoryIndicator"
                key={`view-profile-story-indicator-${index}`}
                onClick={() => openStoryAtIndex(index)}
                type="button"
              />
            ))}
          </div>
          <img alt={`Foto de ${userName}`} className="profile-avatar" src={avatarUrl} />
          <div className="Profile-viewDados">
            <div className="dados">
              <div className="posts">
                <p className="postsCounter">{formatCount(profileCounters.posts)} posts</p>
              </div>
              <div className="followers" onClick={() => void openUsersOverlay("followers")}>
                <p className="followersCounter">
                  {formatCount(profileCounters.followers)} followers
                </p>
              </div>
              <div className="following" onClick={() => void openUsersOverlay("following")}>
                <p className="followingCounter">
                  {formatCount(profileCounters.following)} following
                </p>
              </div>
            </div>
            <p className="profileBio">{bio}</p>
          </div>
        </div>

        <section className="ListRecentlyActivies">
          <div className="tittleActives">
            <p className="tittleActivesText">Recently Activities</p>
          </div>
          <div className="ListActives">
            <div className="activeItem" />
          </div>
        </section>

        <RouteFooter className="FooterProfileChat">
          <input
            className="direct-message-input"
            disabled={!loggedUserId || !recipientProfileId || isSendingMessage}
            onChange={(event) => setMessageInput(event.target.value)}
            onKeyDown={handleMessageInputKeyDown}
            placeholder="Send Message..."
            type="text"
            value={messageInput}
          />
          <RouteButton className="ButtonVideoShow" onClick={toggleVideoVisibility} type="button">
            {isVideoVisible ? <BiHide /> : <BiShow />}
          </RouteButton>
          <RouteButton className="ButtonMoveVideoProfile" type="button">
            <BsArrowsMove />
          </RouteButton>
          <RouteButton className="ButtonConfig" type="button">
            <GoGear aria-hidden="true" />
          </RouteButton>
          <RouteButton
            className="ButtonActiveSoundVideoProfile"
            disabled={bannerType !== "video" || isPauseAnimatedMediaEnabled}
            onClick={toggleVideoSound}
            type="button"
          >
            {isVideoMuted ? <FiVolumeX /> : <FiVolume2 />}
          </RouteButton>
        </RouteFooter>
        {messageError ? <p className="direct-message-status">{messageError}</p> : null}
      </div>

      {isUsersOverlayOpen ? (
        <div
          className="view-profile-users-overlay-backdrop"
          onClick={closeUsersOverlay}
          role="presentation"
        >
          <section
            className="view-profile-users-overlay"
            onClick={(event) => {
              event.stopPropagation();
            }}
          >
            <RouteHeader className="view-profile-users-overlay-header">
              <strong className="view-profile-users-overlay-title">
                {usersOverlayMode === "followers" ? "Seguidores" : "Seguindo"}
              </strong>
              <RouteButton
                className="view-profile-users-overlay-close"
                onClick={closeUsersOverlay}
                type="button"
              >
                <IoClose size={16} />
              </RouteButton>
            </RouteHeader>

            <div className="view-profile-users-overlay-list">
              {isUsersOverlayLoading ? (
                <p className="view-profile-users-overlay-status">Carregando usuarios...</p>
              ) : null}
              {!isUsersOverlayLoading && usersOverlayError ? (
                <p className="view-profile-users-overlay-status">{usersOverlayError}</p>
              ) : null}
              {!isUsersOverlayLoading && !usersOverlayError && usersOverlayItems.length === 0 ? (
                <p className="view-profile-users-overlay-status">
                  {usersOverlayMode === "followers"
                    ? "Sem seguidores."
                    : "Nao segue nenhum usuario."}
                </p>
              ) : null}
              {!isUsersOverlayLoading && !usersOverlayError
                ? usersOverlayItems.map((profileItem) => (
                    <RouteButton
                      className="view-profile-users-overlay-item"
                      key={profileItem.id}
                      onClick={() => openSelectedUserProfile(profileItem)}
                      type="button"
                    >
                      <span className="view-profile-users-overlay-avatar">
                        {profileItem.avatarUrl ? (
                          <img
                            alt={`Avatar de @${profileItem.username}`}
                            className="view-profile-users-overlay-avatar-image"
                            src={profileItem.avatarUrl}
                          />
                        ) : (
                          profileItem.username.slice(0, 2).toUpperCase()
                        )}
                      </span>
                      <span className="view-profile-users-overlay-name">@{profileItem.username}</span>
                    </RouteButton>
                  ))
                : null}
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
}



