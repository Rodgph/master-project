import { type CSSProperties, type FormEvent, type MouseEvent, useEffect, useMemo, useState } from "react";
import { IoIosArrowDown } from "react-icons/io";
import { MdOutlinePushPin } from "react-icons/md";
import { useNavigate } from "react-router-dom";
import {
  readChatVisualCache,
  removeChatVisualCache,
  type ChatVisualCache,
  writeChatVisualCache,
} from "../../auth/chatVisualCache";
import { getLoggedUser } from "../../auth/loggedUser";
import {
  loadConversationMessages,
  sendConversationMessage,
  type DirectMessageRow,
} from "../../auth/directMessageService";
import {
  followProfile,
  getFollowedProfileIdsByTargets,
  getProfileByIdOrUserName,
  unfollowProfile,
  type ProfileOnlineStatus,
} from "../../auth/profileService";
import { usePauseAnimatedMedia } from "../../hooks/usePauseAnimatedMedia";
import "../context-menus/ContextMenus.css";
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
  const [expandedChatIds, setExpandedChatIds] = useState<Record<string, boolean>>({});
  const [expandedMessagesByChatId, setExpandedMessagesByChatId] = useState<
    Record<string, DirectMessageRow[]>
  >({});
  const [isExpandedMessagesLoadingByChatId, setIsExpandedMessagesLoadingByChatId] = useState<
    Record<string, boolean>
  >({});
  const [expandedMessagesErrorByChatId, setExpandedMessagesErrorByChatId] = useState<
    Record<string, string>
  >({});
  const [expandedMessageInputByChatId, setExpandedMessageInputByChatId] = useState<
    Record<string, string>
  >({});
  const [isExpandedSendLoadingByChatId, setIsExpandedSendLoadingByChatId] = useState<
    Record<string, boolean>
  >({});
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
    const expandedDirectChatIds = Object.entries(expandedChatIds)
      .filter(([chatId, isExpanded]) => {
        if (!isExpanded) {
          return false;
        }

        const chat = openedChats.find((openedChat) => openedChat.id === chatId);
        return Boolean(chat && chat.chatType !== "group" && loggedUserId);
      })
      .map(([chatId]) => chatId);

    if (!loggedUserId || expandedDirectChatIds.length === 0) {
      return;
    }

    expandedDirectChatIds.forEach((chatId) => {
      if (expandedMessagesByChatId[chatId] || isExpandedMessagesLoadingByChatId[chatId]) {
        return;
      }

      setIsExpandedMessagesLoadingByChatId((currentState) => ({
        ...currentState,
        [chatId]: true,
      }));

      void loadConversationMessages({
        limit: 60,
        profileAId: loggedUserId,
        profileBId: chatId,
      })
        .then((messages) => {
          setExpandedMessagesByChatId((currentState) => ({
            ...currentState,
            [chatId]: messages,
          }));
          setExpandedMessagesErrorByChatId((currentState) => {
            if (!currentState[chatId]) {
              return currentState;
            }

            const nextState = { ...currentState };
            delete nextState[chatId];
            return nextState;
          });
        })
        .catch(() => {
          setExpandedMessagesErrorByChatId((currentState) => ({
            ...currentState,
            [chatId]: "Nao foi possivel carregar mensagens.",
          }));
        })
        .finally(() => {
          setIsExpandedMessagesLoadingByChatId((currentState) => {
            if (!currentState[chatId]) {
              return currentState;
            }

            const nextState = { ...currentState };
            delete nextState[chatId];
            return nextState;
          });
        });
    });
  }, [
    expandedChatIds,
    expandedMessagesByChatId,
    isExpandedMessagesLoadingByChatId,
    loggedUserId,
    openedChats,
  ]);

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

  function openContextMenu(event: MouseEvent<HTMLElement>, chatId: string) {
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
      navigate(`/direct-message-opened/${chat.id}`, {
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
        navigate(`/direct-message-opened/${chat.id}`, {
          state: { chat: applyVisualToChat(chat, fetchedVisual) },
        });
        return;
      }
    } catch {
      // Keep fallback navigation when profile fetch fails.
    }

    navigate(`/direct-message-opened/${chat.id}`, {
      state: { chat },
    });
  }

  function toggleChatMessageExpand(event: MouseEvent<HTMLButtonElement>, chatId: string) {
    event.preventDefault();
    event.stopPropagation();
    setExpandedChatIds((currentState) => ({
      ...currentState,
      [chatId]: !currentState[chatId],
    }));
  }

  async function handleSendExpandedMessage(
    event: FormEvent<HTMLFormElement>,
    chat: OpenedChat,
  ) {
    event.preventDefault();
    event.stopPropagation();

    if (!loggedUserId || chat.chatType === "group") {
      return;
    }

    const messageInput = (expandedMessageInputByChatId[chat.id] ?? "").trim();

    if (!messageInput || isExpandedSendLoadingByChatId[chat.id]) {
      return;
    }

    setIsExpandedSendLoadingByChatId((currentState) => ({
      ...currentState,
      [chat.id]: true,
    }));

    try {
      const createdMessage = await sendConversationMessage({
        body: messageInput,
        recipientProfileId: chat.id,
        senderProfileId: loggedUserId,
      });

      setExpandedMessagesByChatId((currentState) => ({
        ...currentState,
        [chat.id]: [...(currentState[chat.id] ?? []), createdMessage],
      }));
      setExpandedMessageInputByChatId((currentState) => ({
        ...currentState,
        [chat.id]: "",
      }));
    } catch {
      setExpandedMessagesErrorByChatId((currentState) => ({
        ...currentState,
        [chat.id]: "Falha ao enviar mensagem.",
      }));
    } finally {
      setIsExpandedSendLoadingByChatId((currentState) => {
        if (!currentState[chat.id]) {
          return currentState;
        }

        const nextState = { ...currentState };
        delete nextState[chat.id];
        return nextState;
      });
    }
  }

  return (
    <section aria-label="Chats abertos" className="chats-opened-list">
      {openedChats.map((chat) => {
        const cachedVisual = cachedVisualById[chat.id];
        const chatToDisplay = cachedVisual ? applyVisualToChat(chat, cachedVisual) : chat;
        const isAnimatedBanner =
          chatToDisplay.bannerType === "video" || chatToDisplay.bannerType === "gif";
        const isAnimatedBannerPaused = isPauseAnimatedMediaEnabled && isAnimatedBanner;

        const isExpanded = Boolean(expandedChatIds[chat.id]);
        const expandedMessages = expandedMessagesByChatId[chat.id] ?? [];
        const isExpandedMessagesLoading = Boolean(isExpandedMessagesLoadingByChatId[chat.id]);
        const expandedMessagesError = expandedMessagesErrorByChatId[chat.id];

        return (
          <article
            className={`chat-opened-item${isExpanded ? " is-expanded" : ""}`}
            key={chat.id}
            onContextMenu={(event) => openContextMenu(event, chat.id)}
            style={getChatItemStyle(chatToDisplay, isPauseAnimatedMediaEnabled)}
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
            <button
              className="chat-opened-main"
              onClick={() => {
                void openDirectMessage(chatToDisplay);
              }}
              type="button"
            >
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
                <button
                  aria-label={isExpanded ? "Recolher mensagem" : "Expandir mensagem"}
                  className={`chat-opened-expand-button${isExpanded ? " is-expanded" : ""}`}
                  onClick={(event) => toggleChatMessageExpand(event, chat.id)}
                  type="button"
                >
                  <IoIosArrowDown size={16} />
                </button>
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

            {isExpanded ? (
              <div className="chat-opened-expanded-message">
                {chatToDisplay.chatType === "group" ? (
                  <p className="chat-opened-expanded-status">
                    Visualizacao rapida ainda nao disponivel para grupos.
                  </p>
                ) : isExpandedMessagesLoading ? (
                  <p className="chat-opened-expanded-status">Carregando mensagens...</p>
                ) : expandedMessagesError ? (
                  <p className="chat-opened-expanded-status">{expandedMessagesError}</p>
                ) : expandedMessages.length === 0 ? (
                  <p className="chat-opened-expanded-status">Sem mensagens nessa conversa.</p>
                ) : (
                  <div className="chat-opened-expanded-thread">
                    {expandedMessages.map((message) => {
                      const isSentByLoggedUser = message.sender_profile_id === loggedUserId;
                      return (
                        <div
                          className={`chat-opened-expanded-bubble${isSentByLoggedUser ? " is-sent" : " is-received"}`}
                          key={message.id}
                        >
                          <p className="chat-opened-expanded-text">{message.body}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}

            {isExpanded && chatToDisplay.chatType !== "group" ? (
              <form
                className="direct-message-footer chat-opened-expanded-footer"
                onSubmit={(event) => {
                  void handleSendExpandedMessage(event, chatToDisplay);
                }}
              >
                <input
                  disabled={!loggedUserId || Boolean(isExpandedSendLoadingByChatId[chat.id])}
                  onChange={(changeEvent) => {
                    const nextValue = changeEvent.target.value;
                    setExpandedMessageInputByChatId((currentState) => ({
                      ...currentState,
                      [chat.id]: nextValue,
                    }));
                  }}
                  placeholder="Digite sua mensagem..."
                  type="text"
                  value={expandedMessageInputByChatId[chat.id] ?? ""}
                />
              </form>
            ) : null}
          </article>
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




