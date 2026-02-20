import "./StoryChatList.css";
import "../context-menus/ContextMenus.css";
import { type MouseEvent as ReactMouseEvent, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getLoggedUser } from "../../auth/loggedUser";
import {
  deleteProfileStory,
  getFollowedStoryFeed,
  listActiveStoriesByProfile,
  subscribeToStoryFeed,
  updateProfileStoryCaption,
  type ActiveStoryItem,
  type StoryFeedItem,
} from "../../auth/storyService";
import { usePauseAnimatedMedia } from "../../hooks/usePauseAnimatedMedia";

const STORY_CONTEXT_MENU_WIDTH = 190;
const STORY_CONTEXT_MENU_HEIGHT = 120;
const CONTEXT_MENU_VIEWPORT_PADDING = 8;
const MUTED_STORIES_STORAGE_KEY = "module_chat_muted_story_profiles";
const PINNED_STORIES_STORAGE_KEY = "module_chat_pinned_story_profiles";

type StoryContextMenuState = {
  profileId: string | null;
  visible: boolean;
  x: number;
  y: number;
};

function formatStoryLabel(userName: string) {
  return userName.trim() || "user";
}

function getAvatarText(userName: string) {
  return userName.trim().slice(0, 2).toUpperCase();
}

function getStoryPreviewText(textOverlay: string) {
  const normalizedText = textOverlay.trim();

  if (!normalizedText) {
    return "Story";
  }

  return normalizedText.length > 28 ? `${normalizedText.slice(0, 28)}...` : normalizedText;
}

function getStoryPreferenceStorageKey(baseKey: string, loggedUserId?: string | null) {
  return `${baseKey}:${loggedUserId ?? "guest"}`;
}

function loadStoryPreferenceProfileIds(storageKey: string) {
  const rawData = sessionStorage.getItem(storageKey);

  if (!rawData) {
    return [] as string[];
  }

  try {
    const parsedData: unknown = JSON.parse(rawData);

    if (!Array.isArray(parsedData)) {
      return [] as string[];
    }

    return Array.from(
      new Set(
        parsedData
          .map((profileId) => (typeof profileId === "string" ? profileId.trim() : ""))
          .filter(Boolean),
      ),
    );
  } catch {
    return [] as string[];
  }
}

function getSafeContextMenuPosition(x: number, y: number, width: number, height: number) {
  const maxX = window.innerWidth - width - CONTEXT_MENU_VIEWPORT_PADDING;
  const maxY = window.innerHeight - height - CONTEXT_MENU_VIEWPORT_PADDING;

  return {
    x: Math.max(CONTEXT_MENU_VIEWPORT_PADDING, Math.min(x, maxX)),
    y: Math.max(CONTEXT_MENU_VIEWPORT_PADDING, Math.min(y, maxY)),
  };
}

export function StoryChatList() {
  const navigate = useNavigate();
  const loggedUser = useMemo(() => getLoggedUser(), []);
  const loggedUserId = loggedUser?.id ?? null;
  const mutedStoriesStorageKey = useMemo(
    () => getStoryPreferenceStorageKey(MUTED_STORIES_STORAGE_KEY, loggedUserId),
    [loggedUserId],
  );
  const pinnedStoriesStorageKey = useMemo(
    () => getStoryPreferenceStorageKey(PINNED_STORIES_STORAGE_KEY, loggedUserId),
    [loggedUserId],
  );
  const isPauseAnimatedMediaEnabled = usePauseAnimatedMedia();
  const [storyChatItems, setStoryChatItems] = useState<StoryFeedItem[]>([]);
  const [mutedStoryProfileIds, setMutedStoryProfileIds] = useState<string[]>(() =>
    loadStoryPreferenceProfileIds(mutedStoriesStorageKey),
  );
  const [pinnedStoryProfileIds, setPinnedStoryProfileIds] = useState<string[]>(() =>
    loadStoryPreferenceProfileIds(pinnedStoriesStorageKey),
  );
  const [storyContextMenu, setStoryContextMenu] = useState<StoryContextMenuState>({
    profileId: null,
    visible: false,
    x: 0,
    y: 0,
  });
  const [authorStoryIndexInput, setAuthorStoryIndexInput] = useState("1");
  const [authorStoriesByProfileId, setAuthorStoriesByProfileId] = useState<
    Record<string, ActiveStoryItem[]>
  >({});
  const [isAuthorStoriesLoading, setIsAuthorStoriesLoading] = useState(false);
  const [isEditStoryCaptionOverlayOpen, setIsEditStoryCaptionOverlayOpen] = useState(false);
  const [editStoryProfileId, setEditStoryProfileId] = useState<string | null>(null);
  const [editStoryCaptionInput, setEditStoryCaptionInput] = useState("");
  const [isSavingStoryCaption, setIsSavingStoryCaption] = useState(false);
  const mutedStoryProfileIdSet = useMemo(
    () => new Set(mutedStoryProfileIds),
    [mutedStoryProfileIds],
  );
  const pinnedStoryProfileIdSet = useMemo(
    () => new Set(pinnedStoryProfileIds),
    [pinnedStoryProfileIds],
  );

  const orderedStoryItems = useMemo(() => {
    const originalOrderByProfileId = new Map(
      storyChatItems.map((story, index) => [story.profileId, index]),
    );

    return [...storyChatItems].sort((left, right) => {
      const leftPinnedIndex = pinnedStoryProfileIds.indexOf(left.profileId);
      const rightPinnedIndex = pinnedStoryProfileIds.indexOf(right.profileId);
      const leftIsPinned = leftPinnedIndex !== -1;
      const rightIsPinned = rightPinnedIndex !== -1;

      if (leftIsPinned && rightIsPinned) {
        return leftPinnedIndex - rightPinnedIndex;
      }

      if (leftIsPinned) {
        return -1;
      }

      if (rightIsPinned) {
        return 1;
      }

      const leftIsMuted = mutedStoryProfileIdSet.has(left.profileId);
      const rightIsMuted = mutedStoryProfileIdSet.has(right.profileId);

      if (leftIsMuted && !rightIsMuted) {
        return 1;
      }

      if (!leftIsMuted && rightIsMuted) {
        return -1;
      }

      return (
        (originalOrderByProfileId.get(left.profileId) ?? Number.MAX_SAFE_INTEGER) -
        (originalOrderByProfileId.get(right.profileId) ?? Number.MAX_SAFE_INTEGER)
      );
    });
  }, [mutedStoryProfileIdSet, pinnedStoryProfileIds, storyChatItems]);

  const contextStoryItem = storyContextMenu.profileId
    ? orderedStoryItems.find((story) => story.profileId === storyContextMenu.profileId) ?? null
    : null;
  const isContextStoryFromLoggedUser = Boolean(
    loggedUserId && contextStoryItem && contextStoryItem.profileId === loggedUserId,
  );
  const contextAuthorStories = contextStoryItem
    ? authorStoriesByProfileId[contextStoryItem.profileId] ?? []
    : [];

  useEffect(() => {
    if (!loggedUserId) {
      setStoryChatItems([]);
      return;
    }
    const activeLoggedUserId = loggedUserId;

    let isCancelled = false;

    async function syncStories() {
      try {
        const stories = await getFollowedStoryFeed({
          followerProfileId: activeLoggedUserId,
          limitProfiles: 40,
        });

        if (!isCancelled) {
          setStoryChatItems(stories);
        }
      } catch {
        if (!isCancelled) {
          setStoryChatItems([]);
        }
      }
    }

    void syncStories();

    const unsubscribe = subscribeToStoryFeed({
      followerProfileId: activeLoggedUserId,
      onChange: () => {
        void syncStories();
      },
      onStatus: () => undefined,
    });

    return () => {
      isCancelled = true;
      unsubscribe();
    };
  }, [loggedUserId]);

  useEffect(() => {
    setMutedStoryProfileIds(loadStoryPreferenceProfileIds(mutedStoriesStorageKey));
  }, [mutedStoriesStorageKey]);

  useEffect(() => {
    setPinnedStoryProfileIds(loadStoryPreferenceProfileIds(pinnedStoriesStorageKey));
  }, [pinnedStoriesStorageKey]);

  useEffect(() => {
    try {
      sessionStorage.setItem(mutedStoriesStorageKey, JSON.stringify(mutedStoryProfileIds));
    } catch {
      // Ignore storage errors for context menu preferences.
    }
  }, [mutedStoriesStorageKey, mutedStoryProfileIds]);

  useEffect(() => {
    try {
      sessionStorage.setItem(pinnedStoriesStorageKey, JSON.stringify(pinnedStoryProfileIds));
    } catch {
      // Ignore storage errors for context menu preferences.
    }
  }, [pinnedStoriesStorageKey, pinnedStoryProfileIds]);

  useEffect(() => {
    if (!storyContextMenu.visible) {
      return;
    }

    const handleClickOutside = () => {
      setStoryContextMenu({ profileId: null, visible: false, x: 0, y: 0 });
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setStoryContextMenu({ profileId: null, visible: false, x: 0, y: 0 });
      }
    };

    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
    };

    document.addEventListener("click", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    document.addEventListener("contextmenu", handleContextMenu);

    return () => {
      document.removeEventListener("click", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
      document.removeEventListener("contextmenu", handleContextMenu);
    };
  }, [storyContextMenu.visible]);

  if (orderedStoryItems.length === 0) {
    return null;
  }

  function openStoryViewer(profileId: string) {
    navigate(`/story/view/${profileId}`, {
      state: {
        feedProfileIds: orderedStoryItems.map((story) => story.profileId),
      },
    });
  }

  function openStoryContextMenu(
    event: ReactMouseEvent<HTMLButtonElement>,
    profileId: string,
  ) {
    event.preventDefault();
    event.stopPropagation();

    const safePosition = getSafeContextMenuPosition(
      event.clientX,
      event.clientY,
      STORY_CONTEXT_MENU_WIDTH,
      STORY_CONTEXT_MENU_HEIGHT,
    );

    setStoryContextMenu({
      profileId,
      visible: true,
      x: safePosition.x,
      y: safePosition.y,
    });
    setAuthorStoryIndexInput("1");

    if (loggedUserId && profileId === loggedUserId) {
      setIsAuthorStoriesLoading(true);
      void listActiveStoriesByProfile(profileId)
        .then((stories) => {
          setAuthorStoriesByProfileId((currentState) => ({
            ...currentState,
            [profileId]: stories,
          }));
        })
        .catch(() => {
          setAuthorStoriesByProfileId((currentState) => ({
            ...currentState,
            [profileId]: [],
          }));
        })
        .finally(() => {
          setIsAuthorStoriesLoading(false);
        });
    }
  }

  function closeStoryContextMenu() {
    setStoryContextMenu({ profileId: null, visible: false, x: 0, y: 0 });
    setAuthorStoryIndexInput("1");
  }

  function openEditStoryCaptionOverlay() {
    if (!contextStoryItem || !isContextStoryFromLoggedUser) {
      return;
    }

    setEditStoryProfileId(contextStoryItem.profileId);
    setEditStoryCaptionInput("");
    setIsEditStoryCaptionOverlayOpen(true);
    closeStoryContextMenu();
  }

  function closeEditStoryCaptionOverlay() {
    setIsEditStoryCaptionOverlayOpen(false);
    setEditStoryProfileId(null);
    setEditStoryCaptionInput("");
    setIsSavingStoryCaption(false);
  }

  function toggleMuteStoryProfile(profileId: string) {
    setMutedStoryProfileIds((currentIds) =>
      currentIds.includes(profileId)
        ? currentIds.filter((currentId) => currentId !== profileId)
        : [...currentIds, profileId],
    );
    closeStoryContextMenu();
  }

  function togglePinStoryProfile(profileId: string) {
    setPinnedStoryProfileIds((currentIds) => {
      if (currentIds.includes(profileId)) {
        return currentIds.filter((currentId) => currentId !== profileId);
      }

      return [profileId, ...currentIds];
    });
    closeStoryContextMenu();
  }

  async function deleteStoryByOrder(profileId: string, storyId: string) {
    if (!loggedUserId || profileId !== loggedUserId) {
      return;
    }

    try {
      await deleteProfileStory({ profileId, storyId });
      const [nextAuthorStories, nextFeedStories] = await Promise.all([
        listActiveStoriesByProfile(profileId),
        getFollowedStoryFeed({
          followerProfileId: loggedUserId,
          limitProfiles: 40,
        }),
      ]);

      setAuthorStoriesByProfileId((currentState) => ({
        ...currentState,
        [profileId]: nextAuthorStories,
      }));
      setStoryChatItems(nextFeedStories);

      if (nextAuthorStories.length === 0) {
        closeStoryContextMenu();
      }
    } catch {
      window.alert("Falha ao excluir story.");
    }
  }

  function handleDeleteByIndex(profileId: string) {
    const parsedIndex = Number.parseInt(authorStoryIndexInput, 10);

    if (!Number.isFinite(parsedIndex) || parsedIndex < 1) {
      window.alert("Digite um numero valido.");
      return;
    }

    const storyToDelete = contextAuthorStories[parsedIndex - 1];

    if (!storyToDelete) {
      window.alert("Esse numero de story nao existe.");
      return;
    }

    void deleteStoryByOrder(profileId, storyToDelete.id);
  }

  async function saveStoryCaptionByIndex() {
    if (!loggedUserId || !editStoryProfileId || editStoryProfileId !== loggedUserId) {
      return;
    }

    const parsedIndex = Number.parseInt(authorStoryIndexInput, 10);

    if (!Number.isFinite(parsedIndex) || parsedIndex < 1) {
      window.alert("Digite um numero valido.");
      return;
    }

    const editableStories = authorStoriesByProfileId[editStoryProfileId] ?? [];
    const storyToEdit = editableStories[parsedIndex - 1];

    if (!storyToEdit) {
      window.alert("Esse numero de story nao existe.");
      return;
    }

    setIsSavingStoryCaption(true);

    try {
      await updateProfileStoryCaption({
        caption: editStoryCaptionInput,
        profileId: loggedUserId,
        storyId: storyToEdit.id,
      });

      const [nextAuthorStories, nextFeedStories] = await Promise.all([
        listActiveStoriesByProfile(loggedUserId),
        getFollowedStoryFeed({
          followerProfileId: loggedUserId,
          limitProfiles: 40,
        }),
      ]);

      setAuthorStoriesByProfileId((currentState) => ({
        ...currentState,
        [loggedUserId]: nextAuthorStories,
      }));
      setStoryChatItems(nextFeedStories);
      closeEditStoryCaptionOverlay();
    } catch {
      window.alert("Falha ao atualizar legenda do story.");
      setIsSavingStoryCaption(false);
    }
  }

  function openProfileFromStory(story: StoryFeedItem) {
    navigate(`/view-profile-in-chat/${story.profileId}`, {
      state: {
        chat: {
          avatarText: getAvatarText(story.userName),
          id: story.profileId,
          lastHourMessage: "",
          lastMessage: "Story ativo",
          user: story.userName,
        },
        userName: story.userName,
      },
    });
    closeStoryContextMenu();
  }

  return (
    <section aria-label="Stories de chat" className="story-chat-list">
      {orderedStoryItems.map((story) => {
        const isAnimatedStory =
          story.latestStoryMediaType === "video" || story.latestStoryMediaType === "gif";
        const isStoryPaused = isPauseAnimatedMediaEnabled && isAnimatedStory;
        const isStoryPinned = pinnedStoryProfileIdSet.has(story.profileId);
        const isStoryMuted = mutedStoryProfileIdSet.has(story.profileId);

        return (
        <button
          className={`story-chat-item${isStoryPinned ? " story-chat-item--pinned" : ""}${
            isStoryMuted ? " story-chat-item--muted" : ""
          }`}
          key={story.profileId}
          onClick={() => {
            closeStoryContextMenu();
            openStoryViewer(story.profileId);
          }}
          onContextMenu={(event) => openStoryContextMenu(event, story.profileId)}
          type="button"
        >
          <span className="story-chat-avatar-ring">
            <span
              className="story-chat-avatar"
              style={
                story.latestStoryMediaType === "text"
                  ? { backgroundColor: story.latestStoryBackgroundColor || "#101010" }
                  : undefined
              }
            >
              {story.latestStoryMediaType === "video" && story.latestStoryMediaUrl && !isStoryPaused ? (
                <video
                  className="story-chat-preview-media"
                  muted
                  playsInline
                  preload="metadata"
                  src={story.latestStoryMediaUrl}
                />
              ) : null}

              {story.latestStoryMediaType !== "video" && story.latestStoryMediaUrl && !isStoryPaused ? (
                <img
                  alt={`Preview da story de @${story.userName}`}
                  className="story-chat-preview-media"
                  src={story.latestStoryMediaUrl}
                />
              ) : null}

              {story.latestStoryMediaType === "text" || isStoryPaused ? (
                <span className="story-chat-preview-text">
                  {isStoryPaused ? "Pausado" : getStoryPreviewText(story.latestStoryTextOverlay)}
                </span>
              ) : null}

              <span className="story-chat-name">{formatStoryLabel(story.userName)}</span>
            </span>
          </span>
        </button>
        );
      })}
      {storyContextMenu.visible && contextStoryItem ? (
        <div
          className="story-chat-context-menu"
          onClick={(event) => {
            event.stopPropagation();
          }}
          style={{
            left: storyContextMenu.x,
            top: storyContextMenu.y,
          }}
        >
          {isContextStoryFromLoggedUser ? (
            <>
              {isAuthorStoriesLoading ? (
                <button className="story-chat-context-menu-item" disabled type="button">
                  Carregando stories...
                </button>
              ) : contextAuthorStories.length > 0 ? (
                <div className="story-chat-author-delete-wrap">
                  <label className="story-chat-author-delete-label" htmlFor="story-delete-index-input">
                    Numero do story (1-{contextAuthorStories.length})
                  </label>
                  <input
                    className="story-chat-author-delete-input"
                    id="story-delete-index-input"
                    inputMode="numeric"
                    max={contextAuthorStories.length}
                    min={1}
                    onChange={(event) => setAuthorStoryIndexInput(event.target.value)}
                    type="number"
                    value={authorStoryIndexInput}
                  />
                  <button
                    className="story-chat-context-menu-item story-chat-context-menu-item--danger"
                    onClick={() => handleDeleteByIndex(contextStoryItem.profileId)}
                    type="button"
                  >
                    Excluir story
                  </button>
                  <button
                    className="story-chat-context-menu-item"
                    onClick={openEditStoryCaptionOverlay}
                    type="button"
                  >
                    Editar story
                  </button>
                </div>
              ) : (
                <button className="story-chat-context-menu-item" disabled type="button">
                  Nenhum story ativo
                </button>
              )}
            </>
          ) : (
            <>
              <button
                className="story-chat-context-menu-item"
                onClick={() => toggleMuteStoryProfile(contextStoryItem.profileId)}
                type="button"
              >
                {mutedStoryProfileIdSet.has(contextStoryItem.profileId)
                  ? "Remover silencio"
                  : "Silenciar"}
              </button>
              <button
                className="story-chat-context-menu-item"
                onClick={() => openProfileFromStory(contextStoryItem)}
                type="button"
              >
                Ver perfil
              </button>
              <button
                className="story-chat-context-menu-item"
                onClick={() => togglePinStoryProfile(contextStoryItem.profileId)}
                type="button"
              >
                {pinnedStoryProfileIdSet.has(contextStoryItem.profileId) ? "Desfixar" : "Fixar"}
              </button>
            </>
          )}
        </div>
      ) : null}
      {isEditStoryCaptionOverlayOpen && editStoryProfileId ? (
        <div
          className="story-chat-edit-overlay"
          onClick={closeEditStoryCaptionOverlay}
          role="presentation"
        >
          <div
            className="story-chat-edit-overlay-card"
            onClick={(event) => {
              event.stopPropagation();
            }}
            role="presentation"
          >
            <strong className="story-chat-edit-overlay-title">Editar legenda do story</strong>
            <label className="story-chat-edit-overlay-label" htmlFor="story-edit-index-input">
              Numero do story (1-{(authorStoriesByProfileId[editStoryProfileId] ?? []).length || 1})
            </label>
            <input
              className="story-chat-edit-overlay-input"
              id="story-edit-index-input"
              inputMode="numeric"
              max={(authorStoriesByProfileId[editStoryProfileId] ?? []).length || 1}
              min={1}
              onChange={(event) => setAuthorStoryIndexInput(event.target.value)}
              type="number"
              value={authorStoryIndexInput}
            />
            <label className="story-chat-edit-overlay-label" htmlFor="story-edit-caption-input">
              Legenda
            </label>
            <input
              className="story-chat-edit-overlay-input"
              id="story-edit-caption-input"
              onChange={(event) => setEditStoryCaptionInput(event.target.value)}
              placeholder="Digite a legenda"
              type="text"
              value={editStoryCaptionInput}
            />
            <div className="story-chat-edit-overlay-actions">
              <button
                className="story-chat-edit-overlay-button"
                onClick={closeEditStoryCaptionOverlay}
                type="button"
              >
                Cancelar
              </button>
              <button
                className="story-chat-edit-overlay-button story-chat-edit-overlay-button--primary"
                disabled={isSavingStoryCaption}
                onClick={() => {
                  void saveStoryCaptionByIndex();
                }}
                type="button"
              >
                {isSavingStoryCaption ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}



