import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BsPlusCircle } from "react-icons/bs";
import { useNavigate } from "react-router-dom";
import { ChatsOpenneds, sortPinnedFirst, type OpenedChat } from "../components/chat/ChatsOpenneds";
import { EdgeBackButton } from "../components/layout/EdgeBackButton";
import { RouteButton } from "../components/buttons/RouteButton";
import {
  readChatVisualCache,
  removeChatVisualCache,
  writeChatVisualCache,
} from "../auth/chatVisualCache";
import {
  loadRecentMessagesForProfile,
  loadFavoriteMessagesForProfile,
  subscribeToIncomingMessages,
  type DirectMessageRow,
  type FavoriteDirectMessageEntry,
} from "../auth/directMessageService";
import { HeaderChatList } from "../components/layout/HeaderChatList";
import { RouteHeader } from "../components/layout/RouteHeader";
import { StoryChatList } from "../components/stories/StoryChatList";
import { getLoggedUser } from "../auth/loggedUser";
import {
  createGroupChat,
  type GroupChatPreview,
} from "../auth/groupChatService";
import {
  getProfilesVisualByIds,
  searchProfilesByUserName,
  subscribeToProfileVisual,
  type ProfileOnlineStatus,
  type SearchProfileResult,
  type ProfileVisualResult,
} from "../auth/profileService";
import { useUnreadMessages } from "../hooks/useUnreadMessages";
import "./ListChats.css";

const OPENED_CHATS_STORAGE_KEY = "module_chat_opened_chats";
const HIDDEN_CHATS_STORAGE_KEY = "module_chat_hidden_chats";
const CHAT_MESSAGES_STORAGE_KEY = "module_chat_messages";
const MAX_PERSISTED_MESSAGE_LENGTH = 180;
const TIME_UPDATE_INTERVAL = 60000; // 1 minute
const GROUP_MEMBER_SEARCH_DEBOUNCE_MS = 250;
const GROUP_CHAT_ID_PREFIX = "group:";

type GroupMember = {
  avatarUrl: string;
  id: string;
  userName: string;
};

type ScheduledGroupCreation = {
  avatarUrl: string;
  localId: string;
  memberIds: string[];
  name: string;
  scheduledAt: string;
};

type FavoriteMessageListItem = {
  chat: OpenedChat;
  favoriteCreatedAt: string;
  isSentByLoggedUser: boolean;
  messageId: string;
  messagePreview: string;
};

type PersistedOpenedChat = Pick<
  OpenedChat,
  | "avatarText"
  | "chatType"
  | "groupId"
  | "id"
  | "isPinned"
  | "lastHourMessage"
  | "lastMessage"
  | "onlineStatus"
  | "user"
>;
type HiddenChatsById = Record<string, string>;

function normalizeOpenedChatStatus(value: unknown): ProfileOnlineStatus | undefined {
  if (value === "away" || value === "busy" || value === "offline" || value === "online") {
    return value;
  }

  return undefined;
}

function truncateText(value: string, maxLength: number) {
  if (value.length <= maxLength) {
    return value;
  }

  return value.slice(0, maxLength);
}

function toPersistedOpenedChats(chats: OpenedChat[]) {
  return chats.map<PersistedOpenedChat>((chat) => ({
    avatarText: truncateText(chat.avatarText, 4),
    chatType: chat.chatType,
    groupId: chat.groupId,
    id: chat.id,
    isPinned: chat.isPinned,
    lastHourMessage: truncateText(chat.lastHourMessage, 20),
    lastMessage: truncateText(chat.lastMessage, MAX_PERSISTED_MESSAGE_LENGTH),
    onlineStatus: chat.onlineStatus,
    user: chat.user,
  }));
}

function toMinimalPersistedOpenedChats(chats: OpenedChat[]) {
  return chats.map<PersistedOpenedChat>((chat) => ({
    avatarText: truncateText(chat.avatarText, 4),
    chatType: chat.chatType,
    groupId: chat.groupId,
    id: chat.id,
    isPinned: chat.isPinned,
    lastHourMessage: "",
    lastMessage: "",
    onlineStatus: chat.onlineStatus,
    user: chat.user,
  }));
}

function getAvatarText(userName: string) {
  const normalizedUserName = userName.trim();
  return normalizedUserName.slice(0, 2).toUpperCase();
}

function createLocalId() {
  const randomValue =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  return randomValue;
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim(),
  );
}

function getGroupOpenedChatId(groupId: string) {
  return `${GROUP_CHAT_ID_PREFIX}${groupId}`;
}

function mapGroupPreviewToOpenedChat(
  group: GroupChatPreview,
  options?: { isPinned?: boolean; lastMessage?: string },
): OpenedChat {
  return {
    avatarText: getAvatarText(group.name || "GR"),
    avatarUrl: group.avatarUrl,
    chatType: "group",
    groupId: group.id,
    id: getGroupOpenedChatId(group.id),
    isPinned: options?.isPinned ?? false,
    lastHourMessage: formatLastHourMessage(group.createdAt),
    lastMessage: options?.lastMessage ?? `Grupo com ${group.memberCount} integrante(s).`,
    lastMessageTimestamp: group.createdAt,
    onlineStatus: "online",
    user: group.name,
  };
}

function formatDateTimeLabel(value: string) {
  const parsedDate = Date.parse(value);

  if (Number.isNaN(parsedDate)) {
    return value;
  }

  return new Date(parsedDate).toLocaleString();
}

function formatLastHourMessage(createdAt: string) {
  const parsedDate = new Date(createdAt);

  if (Number.isNaN(parsedDate.getTime())) {
    return "--:--";
  }

  return parsedDate.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getFavoriteMessagePreview(entry: FavoriteDirectMessageEntry) {
  const messageBody = entry.message.body.trim();
  const messageType = entry.message.message_type ?? "text";

  if (messageType === "image") {
    return messageBody ? `Imagem: ${messageBody}` : "Imagem";
  }

  if (messageType === "gif") {
    return messageBody ? `GIF: ${messageBody}` : "GIF";
  }

  if (messageType === "video") {
    return messageBody ? `Video: ${messageBody}` : "Video";
  }

  if (messageType === "audio") {
    return messageBody ? `Audio: ${messageBody}` : "Audio";
  }

  return messageBody || "Mensagem";
}

function updateChatTimes(chats: OpenedChat[]): OpenedChat[] {
  return chats.map((chat) => ({
    ...chat,
    lastHourMessage: chat.lastMessageTimestamp
      ? formatLastHourMessage(chat.lastMessageTimestamp)
      : chat.lastHourMessage,
  }));
}

function isOpenedChat(value: unknown): value is OpenedChat {
  if (!value || typeof value !== "object") {
    return false;
  }

  const chat = value as Partial<OpenedChat>;

  return (
    typeof chat.id === "string" &&
    typeof chat.user === "string" &&
    typeof chat.lastMessage === "string" &&
    typeof chat.lastHourMessage === "string" &&
    typeof chat.avatarText === "string" &&
    (chat.avatarUrl === undefined || typeof chat.avatarUrl === "string") &&
    (chat.bannerType === undefined ||
      chat.bannerType === null ||
      chat.bannerType === "color" ||
      chat.bannerType === "gif" ||
      chat.bannerType === "image" ||
      chat.bannerType === "video") &&
    (chat.bannerValue === undefined || typeof chat.bannerValue === "string") &&
    (chat.lastMessageTimestamp === undefined || typeof chat.lastMessageTimestamp === "string") &&
    (chat.chatType === undefined || chat.chatType === "direct" || chat.chatType === "group") &&
    (chat.groupId === undefined || typeof chat.groupId === "string") &&
    (chat.onlineStatus === undefined ||
      chat.onlineStatus === "away" ||
      chat.onlineStatus === "busy" ||
      chat.onlineStatus === "offline" ||
      chat.onlineStatus === "online") &&
    typeof chat.isPinned === "boolean"
  );
}

function getOpenedChatsStorageKey(loggedUserId?: string | null) {
  return `${OPENED_CHATS_STORAGE_KEY}:${loggedUserId ?? "guest"}`;
}

function getHiddenChatsStorageKey(loggedUserId?: string | null) {
  return `${HIDDEN_CHATS_STORAGE_KEY}:${loggedUserId ?? "guest"}`;
}

function isHiddenChatsById(value: unknown): value is HiddenChatsById {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  return Object.values(value).every((hiddenAt) => typeof hiddenAt === "string");
}

function removeChatMessagesFromStorage(chatId: string, loggedUserId?: string | null) {
  const currentLoggedUserId = loggedUserId ?? "guest";
  const legacyStorageKeys = [
    `${CHAT_MESSAGES_STORAGE_KEY}:${chatId}`,
    `${CHAT_MESSAGES_STORAGE_KEY}:${currentLoggedUserId}:${chatId}`,
  ];

  legacyStorageKeys.forEach((storageKey) => {
    sessionStorage.removeItem(storageKey);
  });

  const messagesPrefix = `${CHAT_MESSAGES_STORAGE_KEY}:`;
  const chatIdSuffix = `:${chatId}`;

  for (let storageIndex = sessionStorage.length - 1; storageIndex >= 0; storageIndex -= 1) {
    const storageKey = sessionStorage.key(storageIndex);

    if (!storageKey) {
      continue;
    }

    if (storageKey.startsWith(messagesPrefix) && storageKey.endsWith(chatIdSuffix)) {
      sessionStorage.removeItem(storageKey);
    }
  }
}

function loadOpenedChatsFromStorage(storageKey: string) {
  const rawData = sessionStorage.getItem(storageKey);

  if (!rawData) {
    return [] as OpenedChat[];
  }

  try {
    const parsedData: unknown = JSON.parse(rawData);

    if (!Array.isArray(parsedData)) {
      return [] as OpenedChat[];
    }

    return sortPinnedFirst(
      parsedData
        .filter(isOpenedChat)
        .map((chat) =>
          chat.id.startsWith(GROUP_CHAT_ID_PREFIX) && !chat.chatType
            ? {
              ...chat,
              chatType: "group",
              groupId: chat.id.slice(GROUP_CHAT_ID_PREFIX.length),
            }
            : chat,
        ),
    );
  } catch {
    return [] as OpenedChat[];
  }
}

function loadHiddenChatsFromStorage(storageKey: string) {
  const rawData = sessionStorage.getItem(storageKey);

  if (!rawData) {
    return {} as HiddenChatsById;
  }

  try {
    const parsedData: unknown = JSON.parse(rawData);

    if (!isHiddenChatsById(parsedData)) {
      return {} as HiddenChatsById;
    }

    return parsedData;
  } catch {
    return {} as HiddenChatsById;
  }
}

export function ListChats() {
  const navigate = useNavigate();
  const loggedUser = useMemo(() => getLoggedUser(), []);
  const { unreadCounts, markAsRead } = useUnreadMessages();
  const openedChatsStorageKey = useMemo(
    () => getOpenedChatsStorageKey(loggedUser?.id),
    [loggedUser?.id],
  );
  const hiddenChatsStorageKey = useMemo(
    () => getHiddenChatsStorageKey(loggedUser?.id),
    [loggedUser?.id],
  );
  const [openedChats, setOpenedChats] = useState<OpenedChat[]>(() =>
    loadOpenedChatsFromStorage(openedChatsStorageKey),
  );
  const [hiddenChatsById, setHiddenChatsById] = useState<HiddenChatsById>(() =>
    loadHiddenChatsFromStorage(hiddenChatsStorageKey),
  );
  const [isIncomingRealtimeSubscribed, setIsIncomingRealtimeSubscribed] = useState(false);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);
  const [isFavoritesLoading, setIsFavoritesLoading] = useState(false);
  const [favoritesError, setFavoritesError] = useState<string | null>(null);
  const [favoriteMessages, setFavoriteMessages] = useState<FavoriteMessageListItem[]>([]);
  const floatingPlusMenuRef = useRef<HTMLDivElement | null>(null);
  const [isFloatingPlusMenuOpen, setIsFloatingPlusMenuOpen] = useState(false);
  const groupAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const groupMemberSearchRef = useRef<HTMLDivElement | null>(null);
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupAvatarPreviewUrl, setGroupAvatarPreviewUrl] = useState("");
  const [groupMemberSearchQuery, setGroupMemberSearchQuery] = useState("");
  const [debouncedGroupMemberSearchQuery, setDebouncedGroupMemberSearchQuery] = useState("");
  const [isGroupMemberSearchOpen, setIsGroupMemberSearchOpen] = useState(false);
  const [isGroupMemberSearchLoading, setIsGroupMemberSearchLoading] = useState(false);
  const [groupMemberSearchError, setGroupMemberSearchError] = useState<string | null>(null);
  const [groupMemberSearchResults, setGroupMemberSearchResults] = useState<SearchProfileResult[]>([]);
  const [selectedGroupMembers, setSelectedGroupMembers] = useState<GroupMember[]>([]);
  const [groupScheduledAt, setGroupScheduledAt] = useState("");
  const [scheduledGroupCreations, setScheduledGroupCreations] = useState<ScheduledGroupCreation[]>(
    [],
  );
  const [groupCreationError, setGroupCreationError] = useState<string | null>(null);
  const openedChatIds = useMemo(
    () =>
      Array.from(
        new Set(
          openedChats
            .filter((chat) => chat.chatType !== "group")
            .map((chat) => chat.id)
            .filter((chatId) => isUuid(chatId)),
        ),
      ).sort(),
    [openedChats],
  );
  const openedChatIdsKey = useMemo(() => openedChatIds.join("|"), [openedChatIds]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;

      if (floatingPlusMenuRef.current && !floatingPlusMenuRef.current.contains(target)) {
        setIsFloatingPlusMenuOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsFloatingPlusMenuOpen(false);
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
      setDebouncedGroupMemberSearchQuery(groupMemberSearchQuery.trim());
    }, GROUP_MEMBER_SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(debounceTimeout);
    };
  }, [groupMemberSearchQuery]);

  useEffect(() => {
    if (!isCreateGroupOpen || !debouncedGroupMemberSearchQuery) {
      setIsGroupMemberSearchLoading(false);
      setGroupMemberSearchError(null);
      setGroupMemberSearchResults([]);
      return;
    }

    let isCancelled = false;
    setIsGroupMemberSearchLoading(true);
    setGroupMemberSearchError(null);

    searchProfilesByUserName(debouncedGroupMemberSearchQuery, {
      excludeUserId: loggedUser?.id,
      limit: 8,
    })
      .then((profiles) => {
        if (isCancelled) {
          return;
        }

        const selectedMemberIds = new Set(selectedGroupMembers.map((member) => member.id));
        setGroupMemberSearchResults(
          profiles.filter((profile) => !selectedMemberIds.has(profile.id)),
        );
      })
      .catch(() => {
        if (isCancelled) {
          return;
        }

        setGroupMemberSearchResults([]);
        setGroupMemberSearchError("Nao foi possivel buscar usuarios.");
      })
      .finally(() => {
        if (!isCancelled) {
          setIsGroupMemberSearchLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [debouncedGroupMemberSearchQuery, isCreateGroupOpen, loggedUser?.id, selectedGroupMembers]);

  useEffect(() => {
    if (!isCreateGroupOpen) {
      return;
    }

    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;

      if (groupMemberSearchRef.current && !groupMemberSearchRef.current.contains(target)) {
        setIsGroupMemberSearchOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsGroupMemberSearchOpen(false);
      }
    }

    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isCreateGroupOpen]);

  function resetGroupCreationForm() {
    setGroupName("");
    setGroupAvatarPreviewUrl("");
    setGroupMemberSearchQuery("");
    setDebouncedGroupMemberSearchQuery("");
    setIsGroupMemberSearchOpen(false);
    setIsGroupMemberSearchLoading(false);
    setGroupMemberSearchError(null);
    setGroupMemberSearchResults([]);
    setSelectedGroupMembers([]);
    setGroupScheduledAt("");
    setGroupCreationError(null);
  }

  function openCreateGroupMenu() {
    setIsFloatingPlusMenuOpen(false);
    resetGroupCreationForm();
    closeFavoritesPanel();
    setIsCreateGroupOpen(true);
  }

  function closeCreateGroupMenu() {
    resetGroupCreationForm();
    setIsCreateGroupOpen(false);
  }

  function toggleFloatingPlusMenu() {
    setIsFloatingPlusMenuOpen((isOpen) => !isOpen);
  }

  function openCreateGroupFromFloatingMenu() {
    setIsFloatingPlusMenuOpen(false);
    openCreateGroupMenu();
  }

  function openCreateStoryMenu() {
    setIsFloatingPlusMenuOpen(false);
    navigate("/story/create");
  }

  function openGroupAvatarPicker() {
    groupAvatarInputRef.current?.click();
  }

  function handleGroupAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0];

    if (!selectedFile) {
      return;
    }

    if (selectedFile.size > 2 * 1024 * 1024) {
      setGroupCreationError("Foto do grupo muito grande. Limite de 2MB.");
      event.target.value = "";
      return;
    }

    const fileReader = new FileReader();
    fileReader.onload = () => {
      if (typeof fileReader.result !== "string") {
        setGroupCreationError("Nao foi possivel carregar a foto do grupo.");
        return;
      }

      setGroupAvatarPreviewUrl(fileReader.result);
      setGroupCreationError(null);
    };
    fileReader.onerror = () => {
      setGroupCreationError("Nao foi possivel carregar a foto do grupo.");
    };
    fileReader.readAsDataURL(selectedFile);
    event.target.value = "";
  }

  function handleGroupMemberSearchChange(event: ChangeEvent<HTMLInputElement>) {
    const nextQuery = event.target.value;
    setGroupMemberSearchQuery(nextQuery);
    setGroupCreationError(null);
    setIsGroupMemberSearchOpen(Boolean(nextQuery.trim()));
  }

  function handleGroupMemberSearchFocus() {
    if (groupMemberSearchQuery.trim()) {
      setIsGroupMemberSearchOpen(true);
    }
  }

  function addGroupMember(profile: SearchProfileResult) {
    setSelectedGroupMembers((currentMembers) => {
      if (currentMembers.some((member) => member.id === profile.id)) {
        return currentMembers;
      }

      return [
        ...currentMembers,
        {
          avatarUrl: profile.avatarUrl,
          id: profile.id,
          userName: profile.username,
        },
      ];
    });
    setGroupMemberSearchQuery("");
    setDebouncedGroupMemberSearchQuery("");
    setGroupMemberSearchResults([]);
    setIsGroupMemberSearchOpen(false);
  }

  function removeGroupMember(memberId: string) {
    setSelectedGroupMembers((currentMembers) =>
      currentMembers.filter((member) => member.id !== memberId),
    );
  }

  function upsertGroupInOpenedChats(group: GroupChatPreview, sourceLabel: "agendado" | "manual") {
    const openedGroupChatId = getGroupOpenedChatId(group.id);
    clearChatFromHiddenList(openedGroupChatId);
    setOpenedChats((currentChats) => {
      const existingGroupChat = currentChats.find(
        (chat) =>
          chat.chatType === "group" &&
          (chat.groupId === group.id || chat.id === openedGroupChatId),
      );

      const nextGroupChat = mapGroupPreviewToOpenedChat(group, {
        isPinned: existingGroupChat?.isPinned ?? false,
        lastMessage:
          sourceLabel === "agendado"
            ? "Grupo criado por agendamento."
            : `Grupo criado com ${group.memberCount} integrante(s).`,
      });

      return sortPinnedFirst([
        nextGroupChat,
        ...currentChats.filter(
          (chat) =>
            !(chat.chatType === "group" && (chat.groupId === group.id || chat.id === openedGroupChatId)),
        ),
      ]);
    });
  }

  const createGroupInSupabase = useCallback(
    async (options: {
      avatarUrl: string;
      memberIds: string[];
      name: string;
      sourceLabel: "agendado" | "manual";
    }) => {
      if (!loggedUser?.id) {
        throw new Error("Voce precisa estar logado para criar grupos.");
      }

      const createdGroup = await createGroupChat({
        avatarUrl: options.avatarUrl,
        creatorProfileId: loggedUser.id,
        memberProfileIds: options.memberIds,
        name: options.name,
      });

      upsertGroupInOpenedChats(createdGroup, options.sourceLabel);
      return createdGroup;
    },
    [loggedUser?.id],
  );

  useEffect(() => {
    if (!loggedUser?.id || scheduledGroupCreations.length === 0) {
      return;
    }

    const interval = window.setInterval(() => {
      const now = Date.now();
      const dueGroups = scheduledGroupCreations.filter(
        (group) => Date.parse(group.scheduledAt) <= now,
      );

      if (dueGroups.length === 0) {
        return;
      }

      dueGroups.forEach((group) => {
        void createGroupInSupabase({
          avatarUrl: group.avatarUrl,
          memberIds: group.memberIds,
          name: group.name,
          sourceLabel: "agendado",
        })
          .then(() => {
            setScheduledGroupCreations((currentScheduledGroups) =>
              currentScheduledGroups.filter((item) => item.localId !== group.localId),
            );
          })
          .catch(() => {
            // Keep scheduled entry to retry on next interval.
          });
      });
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [createGroupInSupabase, loggedUser?.id, scheduledGroupCreations]);

  async function createGroupNow() {
    const normalizedGroupName = groupName.trim();

    if (!normalizedGroupName) {
      setGroupCreationError("Informe o nome do grupo.");
      return;
    }

    if (selectedGroupMembers.length === 0) {
      setGroupCreationError("Selecione pelo menos 1 integrante.");
      return;
    }

    try {
      await createGroupInSupabase({
        avatarUrl: groupAvatarPreviewUrl,
        memberIds: selectedGroupMembers.map((member) => member.id),
        name: normalizedGroupName,
        sourceLabel: "manual",
      });
      setGroupCreationError(null);
      setIsCreateGroupOpen(false);
      resetGroupCreationForm();
    } catch (error) {
      setGroupCreationError(error instanceof Error ? error.message : "Falha ao criar grupo.");
    }
  }

  function scheduleGroupCreation() {
    const normalizedGroupName = groupName.trim();

    if (!normalizedGroupName) {
      setGroupCreationError("Informe o nome do grupo.");
      return;
    }

    if (selectedGroupMembers.length === 0) {
      setGroupCreationError("Selecione pelo menos 1 integrante.");
      return;
    }

    const scheduledTimestamp = Date.parse(groupScheduledAt);

    if (!groupScheduledAt || Number.isNaN(scheduledTimestamp)) {
      setGroupCreationError("Defina uma data valida para o agendamento.");
      return;
    }

    if (scheduledTimestamp <= Date.now()) {
      setGroupCreationError("Escolha um horario futuro para agendar.");
      return;
    }

    setScheduledGroupCreations((currentScheduledGroups) => [
      ...currentScheduledGroups,
      {
        avatarUrl: groupAvatarPreviewUrl,
        localId: createLocalId(),
        memberIds: selectedGroupMembers.map((member) => member.id),
        name: normalizedGroupName,
        scheduledAt: groupScheduledAt,
      },
    ]);

    setGroupCreationError(null);
    setIsCreateGroupOpen(false);
    resetGroupCreationForm();
  }

  function closeFavoritesPanel() {
    setIsFavoritesOpen(false);
    setIsFavoritesLoading(false);
    setFavoritesError(null);
    setFavoriteMessages([]);
  }

  function openFavoriteDirectMessage(item: FavoriteMessageListItem) {
    addUserToOpenedChats(item.chat);
    setIsFavoritesOpen(false);

    navigate(`/direct-message-opened/${item.chat.id}`, {
      state: {
        chat: item.chat,
      },
    });
  }

  async function openFavoritesPanel() {
    const loggedUserId = loggedUser?.id;

    if (!loggedUserId) {
      setFavoritesError("Voce precisa estar logado para ver favoritos.");
      setFavoriteMessages([]);
      return;
    }

    setIsFavoritesOpen(true);
    setIsFavoritesLoading(true);
    setFavoritesError(null);

    try {
      const favoriteEntries = await loadFavoriteMessagesForProfile({
        limit: 120,
        profileId: loggedUserId,
      });
      const otherProfileIds = Array.from(
        new Set(
          favoriteEntries
            .map((entry) =>
              entry.message.sender_profile_id === loggedUserId
                ? entry.message.recipient_profile_id
                : entry.message.sender_profile_id,
            )
            .filter((profileId) => Boolean(profileId) && isUuid(profileId)),
        ),
      );
      const profileById = new Map<string, ProfileVisualResult>();

      otherProfileIds.forEach((profileId) => {
        const cachedVisual = readChatVisualCache(loggedUserId, profileId);

        if (!cachedVisual) {
          return;
        }

        profileById.set(profileId, {
          avatarUrl: cachedVisual.avatarUrl,
          bannerType: cachedVisual.bannerType,
          bannerValue: cachedVisual.bannerValue,
          id: profileId,
          onlineStatus: "online",
          userName: cachedVisual.userName,
        });
      });

      const missingProfileIds = otherProfileIds.filter((profileId) => !profileById.has(profileId));

      if (missingProfileIds.length > 0) {
        const fetchedProfiles = await getProfilesVisualByIds(missingProfileIds);

        fetchedProfiles.forEach((profile) => {
          profileById.set(profile.id, profile);
          writeChatVisualCache(loggedUserId, profile.id, {
            avatarUrl: profile.avatarUrl,
            bannerType: profile.bannerType,
            bannerValue: profile.bannerValue,
            userName: profile.userName,
          });
        });
      }

      const favoriteItems = favoriteEntries
        .map((entry) => {
          const otherProfileId =
            entry.message.sender_profile_id === loggedUserId
              ? entry.message.recipient_profile_id
              : entry.message.sender_profile_id;

          if (!otherProfileId || !isUuid(otherProfileId)) {
            return null;
          }

          const profile = profileById.get(otherProfileId);
          const existingChat = openedChats.find(
            (chat) => chat.chatType !== "group" && chat.id === otherProfileId,
          );
          const nextUserName = profile?.userName ?? existingChat?.user ?? otherProfileId.slice(0, 8);
          const chat: OpenedChat = {
            avatarText: getAvatarText(nextUserName || "U"),
            avatarUrl: profile?.avatarUrl ?? existingChat?.avatarUrl,
            bannerType: profile?.bannerType ?? existingChat?.bannerType,
            bannerValue: profile?.bannerValue ?? existingChat?.bannerValue,
            chatType: "direct",
            id: otherProfileId,
            isPinned: existingChat?.isPinned ?? false,
            lastHourMessage: formatLastHourMessage(entry.message.created_at),
            lastMessage: entry.message.body,
            lastMessageTimestamp: entry.message.created_at,
            onlineStatus:
              normalizeOpenedChatStatus(profile?.onlineStatus) ??
              normalizeOpenedChatStatus(existingChat?.onlineStatus) ??
              "online",
            user: nextUserName,
          };

          return {
            chat,
            favoriteCreatedAt: entry.favoriteCreatedAt,
            isSentByLoggedUser: entry.message.sender_profile_id === loggedUserId,
            messageId: entry.message.id,
            messagePreview: getFavoriteMessagePreview(entry),
          } satisfies FavoriteMessageListItem;
        })
        .filter((entry): entry is FavoriteMessageListItem => Boolean(entry))
        .sort(
          (left, right) =>
            Date.parse(right.favoriteCreatedAt) - Date.parse(left.favoriteCreatedAt),
        );

      setFavoriteMessages(favoriteItems);
      setFavoritesError(null);
    } catch (error) {
      setFavoriteMessages([]);
      setFavoritesError(
        error instanceof Error ? error.message : "Nao foi possivel carregar mensagens favoritas.",
      );
    } finally {
      setIsFavoritesLoading(false);
    }
  }

  function toggleFavoritesPanel() {
    if (isFavoritesOpen) {
      closeFavoritesPanel();
      return;
    }

    void openFavoritesPanel();
  }

  useEffect(() => {
    setOpenedChats(loadOpenedChatsFromStorage(openedChatsStorageKey));
  }, [openedChatsStorageKey]);

  useEffect(() => {
    setHiddenChatsById(loadHiddenChatsFromStorage(hiddenChatsStorageKey));
  }, [hiddenChatsStorageKey]);

  useEffect(() => {
    const persistedChats = toPersistedOpenedChats(openedChats);

    try {
      sessionStorage.setItem(openedChatsStorageKey, JSON.stringify(persistedChats));
      return;
    } catch {
      try {
        sessionStorage.setItem(
          openedChatsStorageKey,
          JSON.stringify(toMinimalPersistedOpenedChats(openedChats)),
        );
        return;
      } catch {
        try {
          sessionStorage.removeItem(openedChatsStorageKey);
        } catch {
          // Ignore storage errors to avoid breaking route rendering.
        }
      }
    }
  }, [openedChats, openedChatsStorageKey]);

  useEffect(() => {
    try {
      if (Object.keys(hiddenChatsById).length === 0) {
        sessionStorage.removeItem(hiddenChatsStorageKey);
        return;
      }

      sessionStorage.setItem(hiddenChatsStorageKey, JSON.stringify(hiddenChatsById));
    } catch {
      // Ignore storage errors to avoid breaking route rendering.
    }
  }, [hiddenChatsById, hiddenChatsStorageKey]);

  function getHiddenAt(chatId: string) {
    return hiddenChatsById[chatId] ?? null;
  }

  function shouldUnhideByMessage(createdAt: string, hiddenAt: string | null) {
    if (!hiddenAt) {
      return true;
    }

    const messageTimestamp = Date.parse(createdAt);
    const hiddenTimestamp = Date.parse(hiddenAt);

    if (Number.isNaN(messageTimestamp) || Number.isNaN(hiddenTimestamp)) {
      return false;
    }

    return messageTimestamp > hiddenTimestamp;
  }

  function hideChatFromList(chatId: string) {
    const hiddenAt = new Date().toISOString();
    setHiddenChatsById((currentHiddenChats) => ({
      ...currentHiddenChats,
      [chatId]: hiddenAt,
    }));
    setOpenedChats((currentChats) => currentChats.filter((chat) => chat.id !== chatId));
  }

  function clearChatFromHiddenList(chatId: string) {
    setHiddenChatsById((currentHiddenChats) => {
      if (!currentHiddenChats[chatId]) {
        return currentHiddenChats;
      }

      const nextHiddenChats = { ...currentHiddenChats };
      delete nextHiddenChats[chatId];
      return nextHiddenChats;
    });
  }

  function addUserToOpenedChats(newChat: OpenedChat) {
    clearChatFromHiddenList(newChat.id);

    setOpenedChats((currentChats) => {
      const existingChat = currentChats.find((chat) => chat.id === newChat.id);

      if (!existingChat) {
        return sortPinnedFirst([newChat, ...currentChats]);
      }

      const mergedChat: OpenedChat = {
        ...newChat,
        chatType: newChat.chatType ?? existingChat.chatType ?? "direct",
        groupId: newChat.groupId ?? existingChat.groupId,
        isPinned: existingChat.isPinned,
        onlineStatus: normalizeOpenedChatStatus(newChat.onlineStatus) ?? existingChat.onlineStatus,
      };

      return sortPinnedFirst([
        mergedChat,
        ...currentChats.filter((chat) => chat.id !== newChat.id),
      ]);
    });
  }

  function upsertReceivedMessageChat(
    message: DirectMessageRow,
    profile: ProfileVisualResult | null,
  ) {
    const senderProfileId = message.sender_profile_id;

    setOpenedChats((currentChats) => {
      const existingChat = currentChats.find((chat) => chat.id === senderProfileId);
      const fallbackUserName = existingChat?.user ?? senderProfileId.slice(0, 8);
      const nextUserName = profile?.userName ?? fallbackUserName;
      const nextChat: OpenedChat = {
        avatarText: getAvatarText(nextUserName || "U"),
        avatarUrl: profile?.avatarUrl ?? existingChat?.avatarUrl,
        bannerType: profile?.bannerType ?? existingChat?.bannerType,
        bannerValue: profile?.bannerValue ?? existingChat?.bannerValue,
        chatType: "direct",
        id: senderProfileId,
        isPinned: existingChat?.isPinned ?? false,
        lastHourMessage: formatLastHourMessage(message.created_at),
        lastMessage: message.body,
        lastMessageTimestamp: message.created_at,
        onlineStatus:
          normalizeOpenedChatStatus(profile?.onlineStatus) ??
          normalizeOpenedChatStatus(existingChat?.onlineStatus) ??
          "online",
        user: nextUserName,
      };

      return sortPinnedFirst([
        nextChat,
        ...currentChats.filter((chat) => chat.id !== senderProfileId),
      ]);
    });
  }

  function applyProfileVisualUpdate(profile: ProfileVisualResult) {
    writeChatVisualCache(loggedUser?.id, profile.id, {
      avatarUrl: profile.avatarUrl,
      bannerType: profile.bannerType,
      bannerValue: profile.bannerValue,
      userName: profile.userName,
    });

    setOpenedChats((currentChats) =>
      currentChats.map((chat) =>
        chat.chatType !== "group" && chat.id === profile.id
          ? {
            ...chat,
            avatarText: getAvatarText(profile.userName || chat.user || "U"),
            avatarUrl: profile.avatarUrl,
            bannerType: profile.bannerType,
            bannerValue: profile.bannerValue,
            onlineStatus: normalizeOpenedChatStatus(profile.onlineStatus) ?? chat.onlineStatus,
            user: profile.userName,
          }
          : chat,
      ),
    );
  }

  useEffect(() => {
    const loggedUserId = loggedUser?.id;

    if (!loggedUserId) {
      return;
    }

    let isCancelled = false;

    async function handleIncomingMessage(message: DirectMessageRow) {
      const hiddenAt = getHiddenAt(message.sender_profile_id);

      if (hiddenAt && !shouldUnhideByMessage(message.created_at, hiddenAt)) {
        return;
      }

      if (hiddenAt) {
        clearChatFromHiddenList(message.sender_profile_id);
      }

      const cachedVisual = readChatVisualCache(loggedUserId, message.sender_profile_id);

      if (cachedVisual) {
        upsertReceivedMessageChat(message, {
          avatarUrl: cachedVisual.avatarUrl,
          bannerType: cachedVisual.bannerType,
          bannerValue: cachedVisual.bannerValue,
          id: message.sender_profile_id,
          onlineStatus: "online",
          userName: cachedVisual.userName,
        });
        return;
      }

      upsertReceivedMessageChat(message, null);

      try {
        const [senderProfile] = await getProfilesVisualByIds([message.sender_profile_id]);

        if (!senderProfile || isCancelled) {
          return;
        }

        writeChatVisualCache(loggedUserId, message.sender_profile_id, {
          avatarUrl: senderProfile.avatarUrl,
          bannerType: senderProfile.bannerType,
          bannerValue: senderProfile.bannerValue,
          userName: senderProfile.userName,
        });
        upsertReceivedMessageChat(message, senderProfile);
      } catch {
        // Keep fallback chat preview even if profile fetch fails.
      }
    }

    const unsubscribeIncomingMessages = subscribeToIncomingMessages({
      onMessage: (message) => {
        void handleIncomingMessage(message);
      },
      onStatus: (status) => {
        setIsIncomingRealtimeSubscribed(status === "SUBSCRIBED");
      },
      recipientProfileId: loggedUserId,
    });

    return () => {
      isCancelled = true;
      unsubscribeIncomingMessages();
      setIsIncomingRealtimeSubscribed(false);
    };
  }, [hiddenChatsById, loggedUser?.id]);

  useEffect(() => {
    const loggedUserId = loggedUser?.id;

    if (!loggedUserId || openedChatIds.length === 0) {
      return;
    }

    const unsubscribeProfiles = openedChatIds
      .filter((chatId) => chatId !== loggedUserId)
      .map((chatId) =>
        subscribeToProfileVisual({
          onProfile: (profile) => {
            applyProfileVisualUpdate(profile);
          },
          profileId: chatId,
        }),
      );

    return () => {
      unsubscribeProfiles.forEach((unsubscribe) => {
        unsubscribe();
      });
    };
  }, [loggedUser?.id, openedChatIdsKey]);

  const syncOpenedChatsFromRecentMessages = useCallback(async () => {
    const activeLoggedUserId = loggedUser?.id;

    if (!activeLoggedUserId) {
      return;
    }

    try {
      const recentMessages = await loadRecentMessagesForProfile({
        limit: 200,
        profileId: activeLoggedUserId,
      });

      if (recentMessages.length === 0) {
        return;
      }

      const latestMessageByOtherProfileId = new Map<string, DirectMessageRow>();
      const chatsToUnhide = new Set<string>();

      recentMessages.forEach((message) => {
        const otherProfileId =
          message.sender_profile_id === activeLoggedUserId
            ? message.recipient_profile_id
            : message.sender_profile_id;

        if (!otherProfileId || otherProfileId === activeLoggedUserId) {
          return;
        }

        const hiddenAt = getHiddenAt(otherProfileId);

        if (hiddenAt && !shouldUnhideByMessage(message.created_at, hiddenAt)) {
          return;
        }

        if (hiddenAt) {
          chatsToUnhide.add(otherProfileId);
        }

        if (!latestMessageByOtherProfileId.has(otherProfileId)) {
          latestMessageByOtherProfileId.set(otherProfileId, message);
        }
      });

      const otherProfileIds = Array.from(latestMessageByOtherProfileId.keys());

      if (otherProfileIds.length === 0) {
        return;
      }

      if (chatsToUnhide.size > 0) {
        setHiddenChatsById((currentHiddenChats) => {
          const nextHiddenChats = { ...currentHiddenChats };
          let hasChange = false;

          chatsToUnhide.forEach((chatId) => {
            if (!nextHiddenChats[chatId]) {
              return;
            }

            delete nextHiddenChats[chatId];
            hasChange = true;
          });

          return hasChange ? nextHiddenChats : currentHiddenChats;
        });
      }

      let profilesById = new Map<string, ProfileVisualResult>();

      try {
        const profiles = await getProfilesVisualByIds(otherProfileIds);

        profilesById = new Map(profiles.map((profile) => [profile.id, profile]));
        profiles.forEach((profile) => {
          writeChatVisualCache(activeLoggedUserId, profile.id, {
            avatarUrl: profile.avatarUrl,
            bannerType: profile.bannerType,
            bannerValue: profile.bannerValue,
            userName: profile.userName,
          });
        });
      } catch {
        // Keep fallback values if profile fetch fails.
      }

      setOpenedChats((currentChats) => {
        const currentChatById = new Map(currentChats.map((chat) => [chat.id, chat]));
        const hydratedChats = otherProfileIds.map<OpenedChat>((otherProfileId) => {
          const message = latestMessageByOtherProfileId.get(otherProfileId)!;
          const existingChat = currentChatById.get(otherProfileId);
          const profile = profilesById.get(otherProfileId);
          const nextUserName = profile?.userName ?? existingChat?.user ?? otherProfileId.slice(0, 8);

          return {
            avatarText: getAvatarText(nextUserName || "U"),
            avatarUrl: profile?.avatarUrl ?? existingChat?.avatarUrl,
            bannerType: profile?.bannerType ?? existingChat?.bannerType,
            bannerValue: profile?.bannerValue ?? existingChat?.bannerValue,
            chatType: "direct",
            id: otherProfileId,
            isPinned: existingChat?.isPinned ?? false,
            lastHourMessage: formatLastHourMessage(message.created_at),
            lastMessage: message.body,
            lastMessageTimestamp: message.created_at,
            onlineStatus:
              normalizeOpenedChatStatus(profile?.onlineStatus) ??
              normalizeOpenedChatStatus(existingChat?.onlineStatus) ??
              "online",
            user: nextUserName,
          };
        });

        const hydratedChatIds = new Set(hydratedChats.map((chat) => chat.id));

        return sortPinnedFirst([
          ...hydratedChats,
          ...currentChats.filter((chat) => !hydratedChatIds.has(chat.id)),
        ]);
      });
    } catch {
      // Keep current list when history sync fails.
    }
  }, [hiddenChatsById, loggedUser?.id]);

  useEffect(() => {
    void syncOpenedChatsFromRecentMessages();
  }, [syncOpenedChatsFromRecentMessages]);

  useEffect(() => {
    if (!loggedUser?.id || isIncomingRealtimeSubscribed) {
      return;
    }

    const pollInterval = window.setInterval(() => {
      void syncOpenedChatsFromRecentMessages();
    }, 1200);

    return () => {
      window.clearInterval(pollInterval);
    };
  }, [isIncomingRealtimeSubscribed, loggedUser?.id, syncOpenedChatsFromRecentMessages]);

  useEffect(() => {
    const timeUpdateInterval = window.setInterval(() => {
      setOpenedChats((currentChats) => updateChatTimes(currentChats));
    }, TIME_UPDATE_INTERVAL);

    return () => {
      window.clearInterval(timeUpdateInterval);
    };
  }, []);

  function deleteChatTotally(chatId: string) {
    setHiddenChatsById((currentHiddenChats) => ({
      ...currentHiddenChats,
      [chatId]: new Date().toISOString(),
    }));
    setOpenedChats((currentChats) => currentChats.filter((chat) => chat.id !== chatId));
    removeChatVisualCache(loggedUser?.id, chatId);
    removeChatMessagesFromStorage(chatId, loggedUser?.id);
  }

  return (
    <main className="list-chats-page">
      <EdgeBackButton ariaLabel="Voltar" enableEscape={false} fallbackPath="/" />
      <HeaderChatList
        onCreateGroup={openCreateGroupMenu}
        onOpenFavorites={toggleFavoritesPanel}
        onUserSelected={addUserToOpenedChats}
      />
      {isFavoritesOpen ? (
        <section className="list-chats-favorites-panel">
          <RouteHeader className="list-chats-favorites-header">
            <div className="list-chats-favorites-title-wrap">
              <h2 className="list-chats-favorites-title">Mensagens favoritas</h2>
              <p className="list-chats-favorites-subtitle">
                Toque para abrir a conversa da mensagem salva.
              </p>
            </div>
            <RouteButton
              className="list-chats-favorites-close-button"
              onClick={closeFavoritesPanel}
              type="button"
            >
              Fechar
            </RouteButton>
          </RouteHeader>

          {isFavoritesLoading ? (
            <p className="list-chats-favorites-status">Carregando favoritos...</p>
          ) : null}
          {!isFavoritesLoading && favoritesError ? (
            <p className="list-chats-favorites-status list-chats-favorites-status--error">
              {favoritesError}
            </p>
          ) : null}
          {!isFavoritesLoading && !favoritesError && favoriteMessages.length === 0 ? (
            <p className="list-chats-favorites-status">Nenhuma mensagem favorita ainda.</p>
          ) : null}

          {!isFavoritesLoading && !favoritesError && favoriteMessages.length > 0 ? (
            <div className="list-chats-favorites-list">
              {favoriteMessages.map((favoriteItem) => (
                <RouteButton
                  className="list-chats-favorite-item"
                  key={favoriteItem.messageId}
                  onClick={() => openFavoriteDirectMessage(favoriteItem)}
                  type="button"
                >
                  <span className="list-chats-favorite-avatar">
                    {favoriteItem.chat.avatarUrl ? (
                      <img
                        alt={`Avatar de @${favoriteItem.chat.user}`}
                        className="list-chats-favorite-avatar-image"
                        src={favoriteItem.chat.avatarUrl}
                      />
                    ) : (
                      favoriteItem.chat.avatarText
                    )}
                  </span>
                  <span className="list-chats-favorite-content">
                    <span className="list-chats-favorite-top">
                      <span className="list-chats-favorite-user">@{favoriteItem.chat.user}</span>
                      <span className="list-chats-favorite-time">
                        {formatDateTimeLabel(favoriteItem.favoriteCreatedAt)}
                      </span>
                    </span>
                    <span className="list-chats-favorite-message">{favoriteItem.messagePreview}</span>
                    <span className="list-chats-favorite-direction">
                      {favoriteItem.isSentByLoggedUser ? "Enviada por voce" : "Recebida"}
                    </span>
                  </span>
                </RouteButton>
              ))}
            </div>
          ) : null}
        </section>
      ) : isCreateGroupOpen ? (
        <section className="list-chats-group-creator">
          <RouteHeader className="list-chats-group-creator-header">
            <div className="list-chats-group-creator-title-wrap">
              <h2 className="list-chats-group-creator-title">Criar Grupo</h2>
              <p className="list-chats-group-creator-subtitle">
                Escolha foto, integrantes e crie agora ou agende.
              </p>
            </div>
            <RouteButton
              className="list-chats-group-creator-close-button"
              onClick={closeCreateGroupMenu}
              type="button"
            >
              Fechar
            </RouteButton>
          </RouteHeader>

          <RouteButton
            className="list-chats-group-avatar-button"
            onClick={openGroupAvatarPicker}
            type="button"
          >
            {groupAvatarPreviewUrl ? (
              <img
                alt="Capa do grupo"
                className="list-chats-group-avatar-image"
                src={groupAvatarPreviewUrl}
              />
            ) : (
              <span className="list-chats-group-avatar-placeholder">Selecionar foto do grupo</span>
            )}
          </RouteButton>
          <input
            accept="image/*,.gif"
            className="list-chats-group-avatar-input-hidden"
            onChange={handleGroupAvatarChange}
            ref={groupAvatarInputRef}
            type="file"
          />

          <input
            className="list-chats-group-name-input"
            onChange={(event) => setGroupName(event.target.value)}
            placeholder="Nome do grupo"
            type="text"
            value={groupName}
          />

          <div className="list-chats-group-members-search-wrap" ref={groupMemberSearchRef}>
            <input
              className="list-chats-group-members-search-input"
              onChange={handleGroupMemberSearchChange}
              onFocus={handleGroupMemberSearchFocus}
              placeholder="Buscar integrantes"
              type="text"
              value={groupMemberSearchQuery}
            />
            {isGroupMemberSearchOpen && groupMemberSearchQuery.trim() ? (
              <div className="list-chats-group-members-dropdown">
                {isGroupMemberSearchLoading ? (
                  <p className="list-chats-group-members-dropdown-status">Buscando usuarios...</p>
                ) : null}
                {!isGroupMemberSearchLoading && groupMemberSearchError ? (
                  <p className="list-chats-group-members-dropdown-status">
                    {groupMemberSearchError}
                  </p>
                ) : null}
                {!isGroupMemberSearchLoading &&
                  !groupMemberSearchError &&
                  groupMemberSearchResults.length === 0 ? (
                  <p className="list-chats-group-members-dropdown-status">
                    Nenhum usuario encontrado
                  </p>
                ) : null}
                {!isGroupMemberSearchLoading && !groupMemberSearchError
                  ? groupMemberSearchResults.map((profile) => (
                    <RouteButton
                      className="list-chats-group-members-dropdown-item"
                      key={profile.id}
                      onClick={() => addGroupMember(profile)}
                      type="button"
                    >
                      <span className="list-chats-group-members-dropdown-avatar">
                        {profile.avatarUrl ? (
                          <img
                            alt={`Avatar de @${profile.username}`}
                            className="list-chats-group-members-dropdown-avatar-image"
                            src={profile.avatarUrl}
                          />
                        ) : (
                          getAvatarText(profile.username)
                        )}
                      </span>
                      <span className="list-chats-group-members-dropdown-name">
                        @{profile.username}
                      </span>
                    </RouteButton>
                  ))
                  : null}
              </div>
            ) : null}
          </div>

          <div className="list-chats-group-members-selected">
            {selectedGroupMembers.length === 0 ? (
              <p className="list-chats-group-members-selected-empty">
                Nenhum integrante selecionado.
              </p>
            ) : (
              selectedGroupMembers.map((member) => (
                <span className="list-chats-group-member-chip" key={member.id}>
                  @{member.userName}
                  <RouteButton
                    className="list-chats-group-member-chip-remove"
                    onClick={() => removeGroupMember(member.id)}
                    type="button"
                  >
                    x
                  </RouteButton>
                </span>
              ))
            )}
          </div>

          <input
            className="list-chats-group-schedule-input"
            min={new Date(Date.now() + 60_000).toISOString().slice(0, 16)}
            onChange={(event) => setGroupScheduledAt(event.target.value)}
            type="datetime-local"
            value={groupScheduledAt}
          />

          <div className="list-chats-group-actions">
            <RouteButton
              className="list-chats-group-create-button"
              onClick={createGroupNow}
              type="button"
            >
              Criar grupo
            </RouteButton>
            <RouteButton
              className="list-chats-group-schedule-button"
              onClick={scheduleGroupCreation}
              type="button"
            >
              Agendar criacao
            </RouteButton>
          </div>

          {groupCreationError ? (
            <p className="list-chats-group-feedback list-chats-group-feedback--error">
              {groupCreationError}
            </p>
          ) : null}

          {scheduledGroupCreations.length > 0 ? (
            <div className="list-chats-group-scheduled-list">
              <strong className="list-chats-group-scheduled-title">Criacoes agendadas</strong>
              {scheduledGroupCreations.map((group) => (
                <p className="list-chats-group-scheduled-item" key={group.localId}>
                  @{group.name} - {formatDateTimeLabel(group.scheduledAt)}
                </p>
              ))}
            </div>
          ) : null}
        </section>
      ) : (
        <>
          <StoryChatList />
          <ChatsOpenneds
            onDeleteChatTotally={deleteChatTotally}
            onRemoveFromList={hideChatFromList}
            onOpenedChatsChange={setOpenedChats}
            openedChats={openedChats}
            unreadCounts={unreadCounts}
            onMarkAsRead={markAsRead}
          />
        </>
      )}

      <div className="floating-plus-menu" ref={floatingPlusMenuRef}>
        {isFloatingPlusMenuOpen ? (
          <div className="floating-plus-dropdown">
            <RouteButton
              className="floating-plus-dropdown-item"
              onClick={openCreateGroupFromFloatingMenu}
              type="button"
            >
              Criar grupo
            </RouteButton>
            <RouteButton
              className="floating-plus-dropdown-item"
              onClick={openCreateStoryMenu}
              type="button"
            >
              Criar story
            </RouteButton>
          </div>
        ) : null}

        <RouteButton
          aria-expanded={isFloatingPlusMenuOpen}
          aria-haspopup="menu"
          className="floating-plus-button"
          onClick={toggleFloatingPlusMenu}
          type="button"
        >
          <BsPlusCircle className="floating-plus-button-icon" size={16} />
        </RouteButton>
      </div>
    </main>
  );
}





