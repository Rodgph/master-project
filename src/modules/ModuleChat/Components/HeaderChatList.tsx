import "./HeaderChatList.css";
import { type ChangeEvent, type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { FaRegStar } from "react-icons/fa6";
import { GoGear } from "react-icons/go";
import { RiUserFollowLine, RiUserUnfollowLine } from "react-icons/ri";
import { useNavigate } from "react-router-dom";
import { writeChatVisualCache } from "../auth/chatVisualCache";
import { type OpenedChat } from "./ChatsOpenneds";
import { getLoggedUser } from "../auth/loggedUser";
import {
  followProfile,
  getFollowedProfileIdsByTargets,
  searchProfilesByUserName,
  unfollowProfile,
  type SearchProfileResult,
} from "../auth/profileService";
import { usePauseAnimatedMedia } from "../hooks/usePauseAnimatedMedia";

function getAvatarText(userName: string) {
  return userName.slice(0, 2).toUpperCase();
}

type HeaderChatListProps = {
  onCreateGroup?: () => void;
  onOpenFavorites?: () => void;
  onUserSelected?: (chat: OpenedChat) => void;
};

function getSearchResultItemStyle(
  profile: SearchProfileResult,
  isPauseAnimatedMediaEnabled: boolean,
): CSSProperties | undefined {
  const isAnimatedBanner = profile.bannerType === "video" || profile.bannerType === "gif";

  if (isPauseAnimatedMediaEnabled && isAnimatedBanner) {
    return undefined;
  }

  if (!profile?.bannerType || !profile.bannerValue || profile.bannerType === "video") {
    return undefined;
  }

  if (profile.bannerType === "color") {
    return { backgroundColor: profile.bannerValue };
  }

  return {
    backgroundImage: `url(${profile.bannerValue})`,
    backgroundPosition: "center",
    backgroundSize: "cover",
  };
}

export function HeaderChatList({
  onCreateGroup,
  onOpenFavorites,
  onUserSelected,
}: HeaderChatListProps) {
  const navigate = useNavigate();
  const loggedUser = useMemo(() => getLoggedUser(), []);
  const isPauseAnimatedMediaEnabled = usePauseAnimatedMedia();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSearchLoading, setIsSearchLoading] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchProfileResult[]>([]);
  const [followedProfilesById, setFollowedProfilesById] = useState<Record<string, boolean>>({});
  const [isFollowActionLoadingById, setIsFollowActionLoadingById] = useState<
    Record<string, boolean>
  >({});
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;

      if (menuRef.current && !menuRef.current.contains(target)) {
        setIsMenuOpen(false);
      }

      if (searchRef.current && !searchRef.current.contains(target)) {
        setIsSearchOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
        setIsSearchOpen(false);
      }
    }

    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    const debounceTimeout = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 250);

    return () => {
      window.clearTimeout(debounceTimeout);
    };
  }, [searchQuery]);

  useEffect(() => {
    if (!debouncedQuery) {
      setIsSearchLoading(false);
      setSearchError(null);
      setSearchResults([]);
      return;
    }

    let isCancelled = false;
    setIsSearchLoading(true);
    setSearchError(null);

    searchProfilesByUserName(debouncedQuery, {
      excludeUserId: loggedUser?.id,
      limit: 8,
    })
      .then((results) => {
        if (isCancelled) {
          return;
        }

        setSearchResults(results);
      })
      .catch(() => {
        if (isCancelled) {
          return;
        }

        setSearchResults([]);
        setSearchError("Erro ao buscar usuarios");
      })
      .finally(() => {
        if (!isCancelled) {
          setIsSearchLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [debouncedQuery, loggedUser?.id]);

  useEffect(() => {
    if (!loggedUser?.id || searchResults.length === 0) {
      setFollowedProfilesById({});
      setIsFollowActionLoadingById({});
      return;
    }

    let isCancelled = false;

    getFollowedProfileIdsByTargets({
      followerProfileId: loggedUser.id,
      targetProfileIds: searchResults.map((profile) => profile.id),
    })
      .then((followedProfileIds) => {
        if (isCancelled) {
          return;
        }

        const followedById = followedProfileIds.reduce<Record<string, boolean>>(
          (accumulator, profileId) => {
            accumulator[profileId] = true;
            return accumulator;
          },
          {},
        );

        setFollowedProfilesById(followedById);
      })
      .catch(() => {
        if (isCancelled) {
          return;
        }

        setFollowedProfilesById({});
      });

    return () => {
      isCancelled = true;
    };
  }, [loggedUser?.id, searchResults]);

  function openRoute(path: string) {
    setIsMenuOpen(false);
    navigate(path);
  }

  function openCreateGroupMenu() {
    setIsMenuOpen(false);
    onCreateGroup?.();
  }

  function handleSearchInputChange(event: ChangeEvent<HTMLInputElement>) {
    const nextSearchQuery = event.target.value;
    setSearchQuery(nextSearchQuery);

    if (!nextSearchQuery.trim()) {
      setSearchResults([]);
      setSearchError(null);
      setIsSearchOpen(false);
      return;
    }

    setIsSearchOpen(true);
  }

  function handleSearchInputFocus() {
    if (searchQuery.trim()) {
      setIsSearchOpen(true);
    }
  }

  function openDirectMessageFromSearch(profile: SearchProfileResult) {
    writeChatVisualCache(loggedUser?.id, profile.id, {
      avatarUrl: profile.avatarUrl,
      bannerType: profile.bannerType,
      bannerValue: profile.bannerValue,
      userName: profile.username,
    });

    const selectedChat: OpenedChat = {
      avatarUrl: profile.avatarUrl,
      avatarText: getAvatarText(profile.username),
      bannerType: profile.bannerType,
      bannerValue: profile.bannerValue,
      chatType: "direct",
      id: profile.id,
      isPinned: false,
      lastHourMessage: "--:--",
      lastMessage: "Conversa iniciada",
      onlineStatus: profile.onlineStatus,
      user: profile.username,
    };

    closeSearchDropdown();
    onUserSelected?.(selectedChat);

    navigate(`/direct-message-openned/${profile.id}`, {
      state: {
        chat: selectedChat,
      },
    });
  }

  function closeSearchDropdown() {
    setIsSearchOpen(false);
    setSearchQuery("");
    setDebouncedQuery("");
    setSearchResults([]);
    setSearchError(null);
    setFollowedProfilesById({});
    setIsFollowActionLoadingById({});
  }

  function openProfileFromSearch(profile: SearchProfileResult) {
    writeChatVisualCache(loggedUser?.id, profile.id, {
      avatarUrl: profile.avatarUrl,
      bannerType: profile.bannerType,
      bannerValue: profile.bannerValue,
      userName: profile.username,
    });

    closeSearchDropdown();

    navigate(`/view-profile-in-chat/${profile.id}`, {
      state: {
        chat: {
          avatarText: getAvatarText(profile.username),
          id: profile.id,
          lastHourMessage: "--:--",
          lastMessage: "Conversa iniciada",
          user: profile.username,
        },
        userName: profile.username,
      },
    });
  }

  async function toggleFollowProfileFromSearch(profile: SearchProfileResult) {
    if (!loggedUser?.id || !profile.id || profile.id === loggedUser.id) {
      return;
    }

    const isFollowing = Boolean(followedProfilesById[profile.id]);
    setIsFollowActionLoadingById((currentState) => ({
      ...currentState,
      [profile.id]: true,
    }));
    setSearchError(null);

    try {
      if (isFollowing) {
        await unfollowProfile({
          followerProfileId: loggedUser.id,
          followingProfileId: profile.id,
        });
        setFollowedProfilesById((currentState) => {
          const nextState = { ...currentState };
          delete nextState[profile.id];
          return nextState;
        });
      } else {
        await followProfile({
          followerProfileId: loggedUser.id,
          followingProfileId: profile.id,
        });
        setFollowedProfilesById((currentState) => ({
          ...currentState,
          [profile.id]: true,
        }));
      }
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "Falha ao atualizar follow.");
    } finally {
      setIsFollowActionLoadingById((currentState) => {
        if (!currentState[profile.id]) {
          return currentState;
        }

        const nextState = { ...currentState };
        delete nextState[profile.id];
        return nextState;
      });
    }
  }

  return (
    <header className="list-chats-header" style={{ position: "relative" }}>
      <div className="list-chats-actions">
        <div className="list-chats-search-wrap" ref={searchRef}>
          <input
            className="list-chats-search-input"
            onChange={handleSearchInputChange}
            onFocus={handleSearchInputFocus}
            placeholder="Search Friend"
            type="text"
            value={searchQuery}
          />
          {isSearchOpen && searchQuery.trim() ? (
            <div className="list-chats-search-results" role="listbox">
              {isSearchLoading ? (
                <p className="list-chats-search-result-status">Buscando usuarios...</p>
              ) : null}
              {!isSearchLoading && searchError ? (
                <p className="list-chats-search-result-status">{searchError}</p>
              ) : null}
              {!isSearchLoading && !searchError && searchResults.length === 0 ? (
                <p className="list-chats-search-result-status">Nenhum usuario encontrado</p>
              ) : null}
              {!isSearchLoading && !searchError
                ? searchResults.map((profile) => (
                    <div
                      className="list-chats-search-result-item"
                      key={profile.id}
                      style={getSearchResultItemStyle(profile, isPauseAnimatedMediaEnabled)}
                    >
                      {(() => {
                        const isAnimatedBanner =
                          profile.bannerType === "video" || profile.bannerType === "gif";
                        const isBannerPaused = isPauseAnimatedMediaEnabled && isAnimatedBanner;

                        return profile.bannerType === "video" && profile.bannerValue && !isBannerPaused ? (
                          <video
                            autoPlay
                            className="list-chats-search-result-item-video"
                            loop
                            muted
                            playsInline
                            src={profile.bannerValue}
                          />
                        ) : null;
                      })()}
                      {(() => {
                        const isAnimatedBanner =
                          profile.bannerType === "video" || profile.bannerType === "gif";
                        const isBannerPaused = isPauseAnimatedMediaEnabled && isAnimatedBanner;

                        return profile.bannerType && profile.bannerValue && !isBannerPaused ? (
                          <span
                            aria-hidden="true"
                            className="list-chats-search-result-item-overlay"
                          />
                        ) : null;
                      })()}
                      <button
                        className="list-chats-search-result-main-action"
                        onClick={() => openDirectMessageFromSearch(profile)}
                        type="button"
                      >
                        <span className="list-chats-search-result-content">
                          <span className="list-chats-search-result-avatar">
                            {profile.avatarUrl ? (
                              <img
                                alt={`Avatar de @${profile.username}`}
                                className="list-chats-search-result-avatar-image"
                                src={profile.avatarUrl}
                              />
                            ) : (
                              getAvatarText(profile.username)
                            )}
                          </span>
                          <span className="list-chats-search-result-name">
                            @{profile.username}
                          </span>
                        </span>
                      </button>
                      <span className="list-chats-search-result-actions">
                        <button
                          className="list-chats-search-open-profile-button"
                          onClick={() => openProfileFromSearch(profile)}
                          type="button"
                        >
                          Abrir perfil
                        </button>
                        <button
                          aria-label={
                            followedProfilesById[profile.id]
                              ? `Parar de seguir @${profile.username}`
                              : `Seguir @${profile.username}`
                          }
                          className={`list-chats-search-follow-button${
                            followedProfilesById[profile.id]
                              ? " list-chats-search-follow-button--active"
                              : ""
                          }`}
                          disabled={Boolean(isFollowActionLoadingById[profile.id])}
                          onClick={() => {
                            void toggleFollowProfileFromSearch(profile);
                          }}
                          type="button"
                        >
                          {followedProfilesById[profile.id] ? (
                            <RiUserUnfollowLine />
                          ) : (
                            <RiUserFollowLine />
                          )}
                        </button>
                      </span>
                    </div>
                  ))
                : null}
            </div>
          ) : null}
        </div>
        <button
          aria-label="Favoritos"
          className="list-chats-action-button"
          onClick={onOpenFavorites}
          type="button"
        >
          <FaRegStar aria-hidden="true" />
        </button>
        <button
          aria-label="Configuracoes"
          className="list-chats-action-button"
          onClick={() => setIsMenuOpen((currentState) => !currentState)}
          type="button"
        >
          <GoGear aria-hidden="true" />
        </button>
      </div>
      {isMenuOpen ? (
        <div
          ref={menuRef}
          style={{
            background: "#0e0e0e",
            border: "1px solid #212121",
            borderRadius: "12px",
            boxShadow: "0 10px 26px rgba(0,0,0,0.45)",
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            padding: "6px",
            position: "absolute",
            right: 0,
            top: "38px",
            width: "190px",
            zIndex: 30,
          }}
        >
          <button
            onClick={openCreateGroupMenu}
            style={{
              background: "transparent",
              border: "none",
              borderRadius: "8px",
              color: "#f5f5f5",
              cursor: "pointer",
              fontSize: "13px",
              maxHeight: "none",
              maxWidth: "none",
              minHeight: "auto",
              minWidth: "100%",
              padding: "8px 10px",
              textAlign: "left",
              width: "100%",
            }}
            type="button"
          >
            Criar grupo
          </button>
          <button
            onClick={() => openRoute("/edit-profile")}
            style={{
              background: "transparent",
              border: "none",
              borderRadius: "8px",
              color: "#f5f5f5",
              cursor: "pointer",
              fontSize: "13px",
              maxHeight: "none",
              maxWidth: "none",
              minHeight: "auto",
              minWidth: "100%",
              padding: "8px 10px",
              textAlign: "left",
              width: "100%",
            }}
            type="button"
          >
            Editar perfil
          </button>
          <button
            onClick={() => openRoute("/privacy")}
            style={{
              background: "transparent",
              border: "none",
              borderRadius: "8px",
              color: "#f5f5f5",
              cursor: "pointer",
              fontSize: "13px",
              maxHeight: "none",
              maxWidth: "none",
              minHeight: "auto",
              minWidth: "100%",
              padding: "8px 10px",
              textAlign: "left",
              width: "100%",
            }}
            type="button"
          >
            Privacidade
          </button>
          <button
            onClick={() => openRoute("/settings")}
            style={{
              background: "transparent",
              border: "none",
              borderRadius: "8px",
              color: "#f5f5f5",
              cursor: "pointer",
              fontSize: "13px",
              maxHeight: "none",
              maxWidth: "none",
              minHeight: "auto",
              minWidth: "100%",
              padding: "8px 10px",
              textAlign: "left",
              width: "100%",
            }}
            type="button"
          >
            Configuracoes
          </button>
        </div>
      ) : null}
    </header>
  );
}
