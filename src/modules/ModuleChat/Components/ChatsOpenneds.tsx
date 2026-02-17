import { type CSSProperties, type MouseEvent, useEffect, useMemo, useState } from "react";
import { MdOutlinePushPin } from "react-icons/md";
import { useNavigate } from "react-router-dom";
import {
  readChatVisualCache,
  removeChatVisualCache,
  type ChatVisualCache,
  writeChatVisualCache,
} from "../auth/chatVisualCache";
import { getLoggedUser } from "../auth/loggedUser";
import {
  followProfile,
  getFollowedProfileIdsByTargets,
  getProfileByIdOrUserName,
  unfollowProfile,
  type ProfileOnlineStatus,
} from "../auth/profileService";
import { usePauseAnimatedMedia } from "../hooks/usePauseAnimatedMedia";
import "./context menus/ContextMenus.css";
import "./ChatsOpenneds.css";

type OpenedChatBannerType = "color" | "gif" | "image" | "video";

export type OpenedChat = {
  avatarUrl?: string;
  bannerType?: OpenedChatBannerType | null;
  bannerValue?: string;
  chatType?: "direct" | "group";
  groupId?: string;
  id: string;
  onlineStatus?: ProfileOnlineStatus;
  user: string;
  lastMessage: string;
  lastHourMessage: string;
  lastMessageTimestamp?: string;
  avatarText: string;
  isPinned: boolean;
};

type ContextMenuState = {
  chatId: string;
  x: number;
  y: number;
};

const CHAT_CONTEXT_MENU_WIDTH = 220;
const CHAT_CONTEXT_MENU_HEIGHT = 194;
const CONTEXT_MENU_VIEWPORT_PADDING = 8;

function getSafeContextMenuPosition(x: number, y: number, width: number, height: number) {
  const maxX = window.innerWidth - width - CONTEXT_MENU_VIEWPORT_PADDING;
  const maxY = window.innerHeight - height - CONTEXT_MENU_VIEWPORT_PADDING;

  return {
    x: Math.max(CONTEXT_MENU_VIEWPORT_PADDING, Math.min(x, maxX)),
    y: Math.max(CONTEXT_MENU_VIEWPORT_PADDING, Math.min(y, maxY)),
  };
}

export function sortPinnedFirst(chats: OpenedChat[]) {
  return [...chats].sort((left, right) => Number(right.isPinned) - Number(left.isPinned));
}

function getAvatarText(userName: string) {
  const normalizedUserName = userName.trim();
  return normalizedUserName.slice(0, 2).toUpperCase();
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim(),
  );
}

function getChatStatusBorderColor(status: ProfileOnlineStatus | undefined) {
  if (status === "away") {
    return "#FF7F50";
  }

  if (status === "busy") {
    return "#C7001B";
  }

  if (status === "offline") {
    return "#888888";
  }

  return "#00FF66";
}

function applyVisualToChat(chat: OpenedChat, visual: ChatVisualCache): OpenedChat {
  if (chat.chatType === "group") {
    return chat;
  }

  const nextUserName = visual.userName || chat.user;

  return {
    ...chat,
    avatarText: nextUserName ? getAvatarText(nextUserName) : chat.avatarText,
    avatarUrl: visual.avatarUrl || chat.avatarUrl,
    bannerType: visual.bannerType ?? chat.bannerType,
    bannerValue: visual.bannerValue || chat.bannerValue,
    user: nextUserName || chat.user,
  };
}

function getChatItemStyle(
  chat: OpenedChat,
  isPauseAnimatedMediaEnabled: boolean,
): CSSProperties | undefined {
  const isAnimatedBanner = chat.bannerType === "video" || chat.bannerType === "gif";

  if (isPauseAnimatedMediaEnabled && isAnimatedBanner) {
    return undefined;
  }

  if (!chat.bannerType || !chat.bannerValue || chat.bannerType === "video") {
    return undefined;
  }

  if (chat.bannerType === "color") {
    return { backgroundColor: chat.bannerValue };
  }

  return {
    backgroundImage: `url(${chat.bannerValue})`,
    backgroundPosition: "center",
    backgroundSize: "cover",
  };
}

type ChatsOpennedsProps = {
  onDeleteChatTotally?: (chatId: string) => void;
  onRemoveFromList?: (chatId: string) => void;
  onOpenedChatsChange: (nextChats: OpenedChat[]) => void;
  openedChats: OpenedChat[];
  unreadCounts?: Record<string, number>;
  onMarkAsRead?: (chatId: string) => void;
};

export function ChatsOpenneds({
  onDeleteChatTotally,
  onRemoveFromList,
  onOpenedChatsChange,
  openedChats,
  unreadCounts,
  onMarkAsRead,
}: ChatsOpennedsProps) {
  const navigate = useNavigate();
  const loggedUserId = useMemo(() => getLoggedUser()?.id ?? null, []);
  const isPauseAnimatedMediaEnabled = usePauseAnimatedMedia();
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [cachedVisualById, setCachedVisualById] = useState<Record<string, ChatVisualCache>>({});
  const [followedChatProfileIds, setFollowedChatProfileIds] = useState<Record<string, boolean>>({});
  const [isFollowActionLoadingByChatId, setIsFollowActionLoadingByChatId] = useState<
    Record<string, boolean>
  >({});

  const activeContextChat = useMemo(
    () => openedChats.find((chat) => chat.id === contextMenu?.chatId),
    [contextMenu, openedChats],
  );
  const canToggleFollowFromContextMenu = Boolean(
    loggedUserId &&
    activeContextChat &&
    activeContextChat.chatType !== "group" &&
    isUuid(activeContextChat.id) &&
    activeContextChat.id !== loggedUserId,
  );
  const isActiveContextChatFollowed = Boolean(
    activeContextChat ? followedChatProfileIds[activeContextChat.id] : false,
  );
  const isActiveContextFollowLoading = Boolean(
    activeContextChat ? isFollowActionLoadingByChatId[activeContextChat.id] : false,
  );

  useEffect(() => {
    function closeContextMenu() {
      setContextMenu(null);
    }

    function closeWithEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setContextMenu(null);
      }
    }

    window.addEventListener("click", closeContextMenu);
    window.addEventListener("keydown", closeWithEscape);

    return () => {
      window.removeEventListener("click", closeContextMenu);
      window.removeEventListener("keydown", closeWithEscape);
    };
  }, []);

  useEffect(() => {
    const nextCachedVisualById = openedChats.reduce<Record<string, ChatVisualCache>>(
      (accumulator, chat) => {
        const cachedVisual = readChatVisualCache(loggedUserId, chat.id);

        if (!cachedVisual) {
          return accumulator;
        }

        accumulator[chat.id] = cachedVisual;
        return accumulator;
      },
      {},
    );

    setCachedVisualById(nextCachedVisualById);
  }, [loggedUserId, openedChats]);

  useEffect(() => {
    if (!loggedUserId) {
      setFollowedChatProfileIds({});
      setIsFollowActionLoadingByChatId({});
      return;
    }

    const directChatProfileIds = Array.from(
      new Set(
        openedChats
          .filter((chat) => chat.chatType !== "group")
          .map((chat) => chat.id)
          .filter((profileId) => isUuid(profileId) && profileId !== loggedUserId),
      ),
    );

    if (directChatProfileIds.length === 0) {
      setFollowedChatProfileIds({});
      setIsFollowActionLoadingByChatId({});
      return;
    }

    let isCancelled = false;

    getFollowedProfileIdsByTargets({
      followerProfileId: loggedUserId,
      targetProfileIds: directChatProfileIds,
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

        setFollowedChatProfileIds(followedById);
      })
      .catch(() => {
        if (!isCancelled) {
          setFollowedChatProfileIds({});
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [loggedUserId, openedChats]);

  function togglePin(chatId: string) {
    onOpenedChatsChange(
      sortPinnedFirst(
        openedChats.map((chat) =>
          chat.id === chatId ? { ...chat, isPinned: !chat.isPinned } : chat,
        ),
      ),
    );
  }

  function openContextMenu(event: MouseEvent<HTMLButtonElement>, chatId: string) {
    event.preventDefault();
    const safePosition = getSafeContextMenuPosition(
      event.clientX,
      event.clientY,
      CHAT_CONTEXT_MENU_WIDTH,
      CHAT_CONTEXT_MENU_HEIGHT,
    );

    setContextMenu({ chatId, x: safePosition.x, y: safePosition.y });
  }

  function handlePinAction() {
    if (!contextMenu) {
      return;
    }

    togglePin(contextMenu.chatId);
    setContextMenu(null);
  }

  function handleRemoveFromListAction() {
    if (!contextMenu) {
      return;
    }

    onRemoveFromList?.(contextMenu.chatId);
    removeChatVisualCache(loggedUserId, contextMenu.chatId);
    setCachedVisualById((currentState) => {
      if (!currentState[contextMenu.chatId]) {
        return currentState;
      }

      const nextState = { ...currentState };
      delete nextState[contextMenu.chatId];
      return nextState;
    });
    onOpenedChatsChange(openedChats.filter((chat) => chat.id !== contextMenu.chatId));
    setContextMenu(null);
  }

  function handleDeleteTotallyAction() {
    if (!contextMenu) {
      return;
    }

    const shouldDeleteChat = window.confirm(
      "Apagar chat totalmente? Essa acao remove o chat da lista e o historico salvo.",
    );

    if (!shouldDeleteChat) {
      return;
    }

    removeChatVisualCache(loggedUserId, contextMenu.chatId);
    setCachedVisualById((currentState) => {
      if (!currentState[contextMenu.chatId]) {
        return currentState;
      }

      const nextState = { ...currentState };
      delete nextState[contextMenu.chatId];
      return nextState;
    });

    if (onDeleteChatTotally) {
      onDeleteChatTotally(contextMenu.chatId);
    } else {
      onOpenedChatsChange(openedChats.filter((chat) => chat.id !== contextMenu.chatId));
    }

    setContextMenu(null);
  }

  async function handleToggleFollowAction() {
    if (!canToggleFollowFromContextMenu || !activeContextChat || !loggedUserId) {
      return;
    }

    const targetProfileId = activeContextChat.id;
    const isCurrentlyFollowed = Boolean(followedChatProfileIds[targetProfileId]);

    setIsFollowActionLoadingByChatId((currentState) => ({
      ...currentState,
      [targetProfileId]: true,
    }));

    try {
      if (isCurrentlyFollowed) {
        await unfollowProfile({
          followerProfileId: loggedUserId,
          followingProfileId: targetProfileId,
        });
        setFollowedChatProfileIds((currentState) => {
          const nextState = { ...currentState };
          delete nextState[targetProfileId];
          return nextState;
        });
      } else {
        await followProfile({
          followerProfileId: loggedUserId,
          followingProfileId: targetProfileId,
        });
        setFollowedChatProfileIds((currentState) => ({
          ...currentState,
          [targetProfileId]: true,
        }));
      }
    } catch {
      window.alert("Falha ao atualizar follow.");
    } finally {
      setIsFollowActionLoadingByChatId((currentState) => {
        if (!currentState[targetProfileId]) {
          return currentState;
        }

        const nextState = { ...currentState };
        delete nextState[targetProfileId];
        return nextState;
      });
      setContextMenu(null);
    }
  }

  async function openDirectMessage(chat: OpenedChat) {
    // Marcar como lido quando abrir o chat
    if (onMarkAsRead) {
      onMarkAsRead(chat.id);
    }

    if (chat.chatType === "group") {
      window.alert("Conversa em grupo em breve.");
      return;
    }

    const localCachedVisual =
      cachedVisualById[chat.id] ?? readChatVisualCache(loggedUserId, chat.id);

    if (localCachedVisual) {
      navigate(`/direct-message-openned/${chat.id}`, {
        state: { chat: applyVisualToChat(chat, localCachedVisual) },
      });
      return;
    }

    try {
      const syncedProfile = await getProfileByIdOrUserName({
        id: chat.id,
        userName: chat.user,
      });

      if (syncedProfile) {
        const fetchedVisual: ChatVisualCache = {
          avatarUrl: syncedProfile.avatarUrl,
          bannerType: syncedProfile.bannerType,
          bannerValue: syncedProfile.bannerValue,
          userName: syncedProfile.userName,
        };

        writeChatVisualCache(loggedUserId, chat.id, fetchedVisual);
        setCachedVisualById((currentState) => ({
          ...currentState,
          [chat.id]: fetchedVisual,
        }));
        navigate(`/direct-message-openned/${chat.id}`, {
          state: { chat: applyVisualToChat(chat, fetchedVisual) },
        });
        return;
      }
    } catch {
      // Keep fallback navigation when profile fetch fails.
    }

    navigate(`/direct-message-openned/${chat.id}`, {
      state: { chat },
    });
  }

  return (
    <section aria-label="Chats abertos" className="chats-opened-list">
      {openedChats.map((chat) => {
        const cachedVisual = cachedVisualById[chat.id];
        const chatToDisplay = cachedVisual ? applyVisualToChat(chat, cachedVisual) : chat;
        const isAnimatedBanner =
          chatToDisplay.bannerType === "video" || chatToDisplay.bannerType === "gif";
        const isAnimatedBannerPaused = isPauseAnimatedMediaEnabled && isAnimatedBanner;

        return (
          <button
            className="chat-opened-item"
            key={chat.id}
            onClick={() => {
              void openDirectMessage(chatToDisplay);
            }}
            onContextMenu={(event) => openContextMenu(event, chat.id)}
            style={getChatItemStyle(chatToDisplay, isPauseAnimatedMediaEnabled)}
            type="button"
          >
            {chatToDisplay.bannerType === "video" &&
              chatToDisplay.bannerValue &&
              !isAnimatedBannerPaused ? (
              <video
                autoPlay
                className="chat-opened-item-video"
                loop
                muted
                playsInline
                src={chatToDisplay.bannerValue}
              />
            ) : null}
            {chatToDisplay.bannerType && chatToDisplay.bannerValue && !isAnimatedBannerPaused ? (
              <span aria-hidden="true" className="chat-opened-item-overlay" />
            ) : null}
            <div
              aria-hidden="true"
              className="chat-opened-left-group"
              style={{ borderColor: getChatStatusBorderColor(chatToDisplay.onlineStatus) }}
            >
              <span className="chat-opened-avatar">
                {chatToDisplay.avatarUrl ? (
                  <img
                    alt={`Avatar de @${chatToDisplay.user}`}
                    className="chat-opened-avatar-image"
                    src={chatToDisplay.avatarUrl}
                  />
                ) : (
                  chatToDisplay.avatarText
                )}
              </span>
            </div>

            <div className="chat-opened-center-group">
              <span className="chat-opened-user">@{chatToDisplay.user}</span>
              <span className="chat-opened-last-message">{chatToDisplay.lastMessage}</span>
            </div>

            <div className="chat-opened-right-group">
              <span className="chat-opened-last-hour">{chatToDisplay.lastHourMessage}</span>
              {unreadCounts && unreadCounts[chat.id] > 0 && (
                <span className="chat-unread-badge">
                  {unreadCounts[chat.id] > 99 ? "99+" : unreadCounts[chat.id]}
                </span>
              )}
              {chatToDisplay.isPinned ? (
                <MdOutlinePushPin className="chat-opened-pin-icon" />
              ) : null}
            </div>
          </button>
        );
      })}

      {contextMenu && activeContextChat ? (
        <div
          className="chat-opened-context-menu"
          role="menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          {canToggleFollowFromContextMenu ? (
            <button
              className="chat-opened-context-action"
              disabled={isActiveContextFollowLoading}
              onClick={() => {
                void handleToggleFollowAction();
              }}
              role="menuitem"
              type="button"
            >
              {isActiveContextFollowLoading
                ? "Atualizando follow..."
                : isActiveContextChatFollowed
                  ? "Parar de seguir"
                  : "Seguir"}
            </button>
          ) : null}
          <button
            className="chat-opened-context-action"
            onClick={handlePinAction}
            role="menuitem"
            type="button"
          >
            {activeContextChat.isPinned ? "Desafixar chat" : "Fixar chat no topo"}
          </button>
          <button
            className="chat-opened-context-action"
            onClick={handleRemoveFromListAction}
            role="menuitem"
            type="button"
          >
            Remover da lista
          </button>
          <button
            className="chat-opened-context-action chat-opened-context-action--danger"
            onClick={handleDeleteTotallyAction}
            role="menuitem"
            type="button"
          >
            Apagar chat totalmente
          </button>
        </div>
      ) : null}
    </section>
  );
}
