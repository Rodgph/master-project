import {
  type ChangeEvent,
  type CSSProperties,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { FiSend } from "react-icons/fi";
import { FaStar, FaStop } from "react-icons/fa";
import { BsEmojiSmile } from "react-icons/bs";
import { GoPencil } from "react-icons/go";
import {
  MdAttachFile,
  MdOutlineKeyboardVoice,
  MdOutlinePushPin,
} from "react-icons/md";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { EdgeBackButton } from "../Components/EdgeBackButton";
import { MediaViewer } from "../Components/MediaViewer";
import { ImageEditorModal } from "../Components/ImageEditorModal";
import { ChatContextMenu } from "../Components/ChatContextMenu";
import { ThemeSelectorModal } from "../Components/ThemeSelectorModal";
import { FontSizeSelector } from "../Components/FontSizeSelector";
import { WallpaperSelector } from "../Components/WallpaperSelector";
import { CurrentUserContextMenu } from "../Components/context menus/CurrentUserContextMenu";
import { MessageContextMenu } from "../Components/context menus/MessageContextMenu";
import { PinnedMessageContextMenu } from "../Components/context menus/PinnedMessageContextMenu";
import {
  readChatVisualCache,
  writeChatVisualCache,
} from "../auth/chatVisualCache";
import {
  addConversationPin,
  addMessageFavorite,
  addMessageFavoriteForAll,
  type DirectMessageEditHistoryRow,
  type DirectMessageType,
  type DirectMessageMediaType,
  type DirectMessageRow,
  deleteConversationMessage,
  loadEditedMessageIds,
  loadMessageEditHistory,
  loadConversationMessages,
  loadConversationPins,
  loadFavoriteMessageIds,
  removeConversationPin,
  removeMessageFavorite,
  sendConversationMessage,
  subscribeToConversationMessages,
  subscribeToConversationPins,
  updateConversationMessage,
  uploadDirectMessageMedia,
} from "../auth/directMessageService";
import {
  updateTheme,
  updateFontSize,
  updateWallpaper,
  exportConversationToJSON,
  exportConversationToTXT,
  DEFAULT_THEMES,
} from "../auth/chatSettingsService";
import { getLoggedUser } from "../auth/loggedUser";
import {
  followProfile,
  getFollowedProfileIdsByTargets,
  getProfileByIdOrUserName,
  searchProfilesByUserName,
  subscribeToProfileVisual,
  unfollowProfile,
  type ProfileViewResult,
  type SearchProfileResult,
} from "../auth/profileService";
import { listActiveStoriesByProfile } from "../auth/storyService";
import { usePauseAnimatedMedia } from "../hooks/usePauseAnimatedMedia";
import { useChatSettings } from "../hooks/useChatSettings";
import { useDarkMode } from "../hooks/useDarkMode";
import { useAppTheme } from "../hooks/useAppTheme";
import { useFontSize } from "../hooks/useFontSize";
import { useWallpaper } from "../hooks/useWallpaper";
import { useNotifications } from "../hooks/useNotifications";
import { getSupabaseClient } from "../../../lib/supabase";
import "../styles/global.css";
import "./DirectMessageOpenned.css";

type DirectMessageState = {
  chat?: {
    avatarUrl?: string;
    bannerType?: "color" | "gif" | "image" | "video" | null;
    bannerValue?: string;
    id: string;
    user: string;
    lastMessage: string;
    lastHourMessage: string;
    avatarText: string;
  };
};

type DirectMessageBubbleSide = "left" | "right";

type DirectMessage = {
  id: string;
  mediaType: DirectMessageMediaType | null;
  mediaUrl: string | null;
  replyToMessageIds: string[];
  side: DirectMessageBubbleSide;
  text: string;
  timestamp: number;
};

type ContextMenuState = {
  visible: boolean;
  x: number;
  y: number;
  messageId: string | null;
};

type CurrentUserContextMenuState = {
  visible: boolean;
  x: number;
  y: number;
};

type ChatContextMenuState = {
  visible: boolean;
  x: number;
  y: number;
};

type PinnedMessageContextMenuState = {
  visible: boolean;
  x: number;
  y: number;
  messageId: string | null;
};

type EditHistoryMenuState = {
  entries: DirectMessageEditHistoryRow[];
  error: string | null;
  loading: boolean;
  messageId: string | null;
  visible: boolean;
  x: number;
  y: number;
};

const DEFAULT_LAST_MESSAGE = "Conversa iniciada";
const MAX_MESSAGE_LENGTH = 600;
const ATTACHMENT_ACCEPT = "image/*,video/*,audio/*,.gif";
const MESSAGE_CONTEXT_MENU_WIDTH = 56;
const MESSAGE_CONTEXT_MENU_ITEM_HEIGHT = 44;
const MESSAGE_CONTEXT_MENU_PADDING = 8;
const CURRENT_USER_CONTEXT_MENU_WIDTH = 180;
const CURRENT_USER_CONTEXT_MENU_HEIGHT = 52;
const CONTEXT_MENU_VIEWPORT_PADDING = 8;
const FAVORITE_SCOPE_SUBMENU_WIDTH = 164;
const FAVORITE_SCOPE_SUBMENU_HEIGHT = 92;
const FAVORITE_SCOPE_SUBMENU_GAP = 8;
const FAVORITE_SCOPE_SUBMENU_CLOSE_DELAY_MS = 220;
const MAX_REPLY_REFERENCES = 10;
const FORWARD_SEARCH_DEBOUNCE_MS = 250;
const FORWARD_SEARCH_LIMIT = 8;
const EDIT_HISTORY_MENU_WIDTH = 240;
const EDIT_HISTORY_MENU_HEIGHT = 240;
const EDIT_HISTORY_LIMIT = 20;
const PINNED_CONTEXT_MENU_WIDTH = 170;
const PINNED_CONTEXT_MENU_HEIGHT = 52;

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim(),
  );
}

function getAvatarText(userName: string) {
  return userName.slice(0, 2).toUpperCase();
}

function inferAttachmentType(file: File): DirectMessageMediaType | null {
  const mimeType = file.type.toLowerCase();

  if (mimeType.startsWith("audio/")) {
    return "audio";
  }

  if (mimeType.startsWith("video/")) {
    return "video";
  }

  if (mimeType === "image/gif") {
    return "gif";
  }

  if (mimeType.startsWith("image/")) {
    return "image";
  }

  const fileExtension = file.name.split(".").pop()?.toLowerCase();

  if (fileExtension === "gif") {
    return "gif";
  }

  if (
    fileExtension === "mp3" ||
    fileExtension === "wav" ||
    fileExtension === "ogg" ||
    fileExtension === "m4a" ||
    fileExtension === "aac" ||
    fileExtension === "flac"
  ) {
    return "audio";
  }

  if (fileExtension === "mp4" || fileExtension === "webm" || fileExtension === "mov") {
    return "video";
  }

  if (fileExtension === "jpg" || fileExtension === "jpeg" || fileExtension === "png") {
    return "image";
  }

  return null;
}

function normalizeMessageMediaType(messageType: DirectMessageRow["message_type"]) {
  if (
    messageType === "image" ||
    messageType === "gif" ||
    messageType === "video" ||
    messageType === "audio"
  ) {
    return messageType;
  }

  return null;
}

function getFallbackMediaLabel(mediaType: DirectMessageMediaType) {
  if (mediaType === "audio") {
    return "Audio";
  }

  if (mediaType === "video") {
    return "Video";
  }

  if (mediaType === "gif") {
    return "GIF";
  }

  return "Imagem";
}

function isAnimatedMediaType(mediaType: DirectMessageMediaType | null) {
  return mediaType === "gif" || mediaType === "video";
}

function normalizeMimeType(value: string) {
  return value.split(";")[0].trim().toLowerCase();
}

function getPreferredAudioMimeType() {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }

  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/ogg",
    "audio/mp4",
    "audio/mpeg",
  ];

  return candidates.find((mimeType) => MediaRecorder.isTypeSupported(mimeType)) ?? "";
}

function getAudioFileNameByMimeType(mimeType: string) {
  const normalizedMimeType = normalizeMimeType(mimeType);

  if (normalizedMimeType === "audio/ogg") {
    return "audio.ogg";
  }

  if (normalizedMimeType === "audio/mp4") {
    return "audio.m4a";
  }

  if (normalizedMimeType === "audio/mpeg") {
    return "audio.mp3";
  }

  return "audio.webm";
}

function getMessageTextToRender(message: DirectMessage) {
  const normalizedText = message.text.trim();

  if (!normalizedText) {
    if (message.mediaType && !message.mediaUrl) {
      return `${getFallbackMediaLabel(message.mediaType)} indisponivel`;
    }

    return "";
  }

  if (message.mediaType && !message.mediaUrl) {
    return normalizedText;
  }

  if (!message.mediaType) {
    return normalizedText;
  }

  return normalizedText === getFallbackMediaLabel(message.mediaType) ? "" : normalizedText;
}

function getReplyPreviewText(message: DirectMessage) {
  const renderedText = getMessageTextToRender(message);

  if (renderedText) {
    return renderedText.slice(0, 120);
  }

  if (message.mediaType) {
    return getFallbackMediaLabel(message.mediaType);
  }

  return "Mensagem";
}

function getForwardMessagePayload(message: DirectMessage) {
  const normalizedText = message.text.trim();

  if (message.mediaType && message.mediaUrl) {
    return {
      body: normalizedText || getFallbackMediaLabel(message.mediaType),
      mediaUrl: message.mediaUrl,
      messageType: message.mediaType as DirectMessageType,
    };
  }

  if (normalizedText) {
    return {
      body: normalizedText,
      mediaUrl: null,
      messageType: "text" as const,
    };
  }

  if (message.mediaType) {
    return {
      body: getFallbackMediaLabel(message.mediaType),
      mediaUrl: null,
      messageType: "text" as const,
    };
  }

  return null;
}

function getMessageSenderLabel(message: DirectMessage, userName: string) {
  return message.side === "right" ? "Voce" : `@${userName}`;
}

function formatEditHistoryTime(value: string) {
  const parsedDate = Date.parse(value);

  if (Number.isNaN(parsedDate)) {
    return "--:--";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "2-digit",
  }).format(parsedDate);
}

type ParsedEditSnapshot = {
  body: string;
  mediaUrl: string | null;
  messageType: DirectMessageType | null;
};

function parseEditSnapshot(value: string): ParsedEditSnapshot | null {
  const trimmedValue = value.trim();

  if (!trimmedValue.startsWith("{") || !trimmedValue.endsWith("}")) {
    return null;
  }

  try {
    const parsed = JSON.parse(trimmedValue) as {
      body?: unknown;
      mediaUrl?: unknown;
      messageType?: unknown;
      schema?: unknown;
    };

    if (parsed.schema !== "direct_message_edit_snapshot_v1") {
      return null;
    }

    return {
      body: typeof parsed.body === "string" ? parsed.body : "",
      mediaUrl: typeof parsed.mediaUrl === "string" ? parsed.mediaUrl : null,
      messageType:
        parsed.messageType === "text" ||
        parsed.messageType === "image" ||
        parsed.messageType === "gif" ||
        parsed.messageType === "video" ||
        parsed.messageType === "audio"
          ? parsed.messageType
          : null,
    };
  } catch {
    return null;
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

function getDirectMessagePageStyle(wallpaperUrl: string | null): CSSProperties | undefined {
  const normalizedWallpaper = wallpaperUrl?.trim() ?? "";

  if (!normalizedWallpaper) {
    return undefined;
  }

  if (
    normalizedWallpaper.startsWith("#") ||
    normalizedWallpaper.startsWith("rgb(") ||
    normalizedWallpaper.startsWith("rgba(") ||
    normalizedWallpaper.startsWith("hsl(") ||
    normalizedWallpaper.startsWith("hsla(") ||
    normalizedWallpaper.startsWith("linear-gradient(") ||
    normalizedWallpaper.startsWith("radial-gradient(")
  ) {
    return {
      background: normalizedWallpaper,
    };
  }

  return {
    backgroundImage: `url(${normalizedWallpaper})`,
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
    backgroundSize: "cover",
  };
}

function normalizeReplyIdsFromRow(message: DirectMessageRow) {
  const idsFromArray = Array.isArray(message.reply_to_message_ids)
    ? message.reply_to_message_ids
    : [];
  const idsFromLegacyField =
    typeof message.reply_to_message_id === "string" ? [message.reply_to_message_id] : [];

  const uniqueIds = new Set<string>();

  [...idsFromArray, ...idsFromLegacyField].forEach((messageIdCandidate) => {
    const normalizedMessageId =
      typeof messageIdCandidate === "string" ? messageIdCandidate.trim() : "";

    if (!normalizedMessageId || !isUuid(normalizedMessageId)) {
      return;
    }

    uniqueIds.add(normalizedMessageId);
  });

  return [...uniqueIds];
}

function mapMessageToBubble(message: DirectMessageRow, loggedUserId: string): DirectMessage {
  const mediaType = normalizeMessageMediaType(message.message_type);
  const mediaUrl = typeof message.media_url === "string" ? message.media_url.trim() : "";
  const replyToMessageIds = normalizeReplyIdsFromRow(message);

  return {
    id: message.id,
    mediaType,
    mediaUrl: mediaType && mediaUrl ? mediaUrl : null,
    replyToMessageIds,
    side: message.sender_profile_id === loggedUserId ? "right" : "left",
    text: message.body,
    timestamp: Date.parse(message.created_at) || Date.now(),
  };
}

function mergeMessage(messages: DirectMessage[], nextMessage: DirectMessage) {
  const existingMessageIndex = messages.findIndex((message) => message.id === nextMessage.id);

  if (existingMessageIndex === -1) {
    return [...messages, nextMessage].sort((left, right) => left.timestamp - right.timestamp);
  }

  const nextMessages = [...messages];
  nextMessages[existingMessageIndex] = nextMessage;

  return nextMessages;
}

function getInitialMessages(lastMessage: string) {
  const normalizedLastMessage = lastMessage.trim();

  if (!normalizedLastMessage || normalizedLastMessage === DEFAULT_LAST_MESSAGE) {
    return [] as DirectMessage[];
  }

  return [
    {
      id: "initial-last-message",
      mediaType: null,
      mediaUrl: null,
      replyToMessageIds: [],
      side: "left",
      text: normalizedLastMessage,
      timestamp: Date.now(),
    },
  ] as DirectMessage[];
}

export function DirectMessageOpenned() {
  const navigate = useNavigate();
  const { chatId } = useParams<{ chatId: string }>();
  const location = useLocation();
  const state = location.state as DirectMessageState | null;
  const messageListRef = useRef<HTMLElement | null>(null);
  const messageFormRef = useRef<HTMLFormElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const favoriteScopeTriggerRef = useRef<HTMLDivElement | null>(null);
  const favoriteScopeCloseTimeoutRef = useRef<number | null>(null);
  const loggedUserId = useMemo(() => getLoggedUser()?.id ?? null, []);
  const isPauseAnimatedMediaEnabled = usePauseAnimatedMedia();
  const resolvedChatId = state?.chat?.id ?? chatId ?? null;
  const cachedVisual = useMemo(
    () => (resolvedChatId ? readChatVisualCache(loggedUserId, resolvedChatId) : null),
    [loggedUserId, resolvedChatId],
  );
  const [profile, setProfile] = useState<ProfileViewResult | null>(null);
  const recipientProfileId = useMemo(() => {
    if (resolvedChatId && isUuid(resolvedChatId)) {
      return resolvedChatId;
    }

    if (profile?.id && isUuid(profile.id)) {
      return profile.id;
    }

    return null;
  }, [profile?.id, resolvedChatId]);
  const [messageInput, setMessageInput] = useState("");
  const [selectedMediaFile, setSelectedMediaFile] = useState<File | null>(null);
  const [selectedMediaType, setSelectedMediaType] = useState<DirectMessageMediaType | null>(null);
  const [selectedMediaPreviewUrl, setSelectedMediaPreviewUrl] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [mediaLoadErrorByMessageId, setMediaLoadErrorByMessageId] = useState<Record<string, boolean>>(
    {},
  );
  const [replyingToMessageIds, setReplyingToMessageIds] = useState<string[]>([]);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [isRealtimeSubscribed, setIsRealtimeSubscribed] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    visible: false,
    x: 0,
    y: 0,
    messageId: null,
  });
  const [editHistoryMenu, setEditHistoryMenu] = useState<EditHistoryMenuState>({
    entries: [],
    error: null,
    loading: false,
    messageId: null,
    visible: false,
    x: 0,
    y: 0,
  });
  const [isFavoriteScopeMenuOpen, setIsFavoriteScopeMenuOpen] = useState(false);
  const [favoriteScopeMenuPosition, setFavoriteScopeMenuPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const [currentUserContextMenu, setCurrentUserContextMenu] = useState<CurrentUserContextMenuState>(
    {
      visible: false,
      x: 0,
      y: 0,
    },
  );
  const [pinnedMessageContextMenu, setPinnedMessageContextMenu] =
    useState<PinnedMessageContextMenuState>({
      visible: false,
      x: 0,
      y: 0,
      messageId: null,
    });
  const [isFollowingCurrentUser, setIsFollowingCurrentUser] = useState(false);
  const [isCurrentUserFollowLoading, setIsCurrentUserFollowLoading] = useState(false);
  const [isCurrentUserFollowRealtimeSubscribed, setIsCurrentUserFollowRealtimeSubscribed] =
    useState(false);
  const [favoriteMessageIds, setFavoriteMessageIds] = useState<string[]>([]);
  const [editedMessageIds, setEditedMessageIds] = useState<string[]>([]);
  const [pinnedMessageIds, setPinnedMessageIds] = useState<string[]>([]);
  const [forwardingMessageId, setForwardingMessageId] = useState<string | null>(null);
  const [forwardSearchQuery, setForwardSearchQuery] = useState("");
  const [debouncedForwardSearchQuery, setDebouncedForwardSearchQuery] = useState("");
  const [forwardSearchResults, setForwardSearchResults] = useState<SearchProfileResult[]>([]);
  const [forwardSearchError, setForwardSearchError] = useState<string | null>(null);
  const [isForwardSearchLoading, setIsForwardSearchLoading] = useState(false);
  const [isForwardingMessage, setIsForwardingMessage] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [storyIndicatorsCount, setStoryIndicatorsCount] = useState(0);
  const [isMediaViewerOpen, setIsMediaViewerOpen] = useState(false);
  const [isImageEditorOpen, setIsImageEditorOpen] = useState(false);
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [chatContextMenu, setChatContextMenu] = useState<ChatContextMenuState>({
    visible: false,
    x: 0,
    y: 0,
  });
  const [isThemeSelectorOpen, setIsThemeSelectorOpen] = useState(false);
  const [isFontSizeSelectorOpen, setIsFontSizeSelectorOpen] = useState(false);
  const [isWallpaperSelectorOpen, setIsWallpaperSelectorOpen] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const zoomedImageDragRef = useRef<{
    originX: number;
    originY: number;
    x: number;
    y: number;
  } | null>(null);
  const pendingEditedMediaFileRef = useRef<File | null>(null);
  const [zoomTranslate, setZoomTranslate] = useState({ x: 0, y: 0 });

  // Hooks globais
  const { isDarkMode, toggle: toggleDarkModeGlobal } = useDarkMode();
  const { currentTheme, setTheme } = useAppTheme();
  const { fontSize, changeFontSize } = useFontSize();
  const { wallpaperUrl, changeWallpaper } = useWallpaper();
  const { showNotification, requestPermission } = useNotifications();

  // Chat settings hook
  const { settings: chatSettings, updateSettings } = useChatSettings(
    loggedUserId && recipientProfileId ? `${loggedUserId}-${recipientProfileId}` : "",
    loggedUserId || ""
  );

  // Handlers funcionais
  const handleToggleDarkMode = () => {
    toggleDarkModeGlobal();
    if (loggedUserId && recipientProfileId) {
      updateSettings({ dark_mode_enabled: !isDarkMode });
    }
  };

  const handleToggleNotifications = async () => {
    const currentState = chatSettings?.notifications_enabled ?? true;
    const newState = !currentState;

    if (newState) {
      const hasPermission = await requestPermission();
      if (hasPermission) {
        showNotification("Notificações ativadas", {
          body: "Você receberá notificações de novas mensagens",
        });
      }
    }

    if (loggedUserId && recipientProfileId) {
      await updateSettings({ notifications_enabled: newState });
    }
  };

  const handleToggleSound = async () => {
    const currentState = chatSettings?.sound_enabled ?? true;
    const newState = !currentState;

    if (loggedUserId && recipientProfileId) {
      await updateSettings({ sound_enabled: newState });
    }
  };

  // Remover sync settings com local state (vamos usar só os hooks globais)

  // Chat context menu handlers
  const handleChatContextMenu = (event: React.MouseEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();

    const target = event.target as HTMLElement | null;

    if (target?.closest(".direct-message-bubble")) {
      return;
    }

    setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
    closePinnedMessageContextMenu();
    closeEditHistoryMenu();
    setCurrentUserContextMenu({ visible: false, x: 0, y: 0 });
    setIsFavoriteScopeMenuOpen(false);
    setFavoriteScopeMenuPosition(null);

    setChatContextMenu({
      visible: true,
      x: event.clientX,
      y: event.clientY,
    });
  };

  const closeChatContextMenu = () => {
    setChatContextMenu({
      visible: false,
      x: 0,
      y: 0,
    });
  };

  const openThemeSelector = () => {
    setIsThemeSelectorOpen(true);
  };

  const openFontSelector = () => {
    setIsFontSizeSelectorOpen(true);
  };

  const openWallpaperSelector = () => {
    setIsWallpaperSelectorOpen(true);
  };

  const downloadMessages = () => {
    const format = window.confirm("Exportar como JSON? (OK = JSON, Cancelar = TXT)");

    if (format) {
      exportConversationToJSON(messages, `${loggedUserId}-${recipientProfileId}`, userName);
    } else {
      exportConversationToTXT(messages, `${loggedUserId}-${recipientProfileId}`, userName);
    }
  };

  const handleThemeSelect = async (themeId: string) => {
    const theme = DEFAULT_THEMES.find(t => t.id === themeId);
    if (theme) {
      setTheme(theme);
      if (loggedUserId && recipientProfileId) {
        await updateTheme(
          `${loggedUserId}-${recipientProfileId}`,
          loggedUserId,
          themeId
        );
      }
    }
  };

  const handleFontSizeSelect = async (size: "small" | "medium" | "large") => {
    changeFontSize(size);

    if (loggedUserId && recipientProfileId) {
      await updateFontSize(
        `${loggedUserId}-${recipientProfileId}`,
        loggedUserId,
        size
      );
    }
  };

  const handleWallpaperSelect = async (wallpaperUrl: string | null) => {
    changeWallpaper(wallpaperUrl);

    if (loggedUserId && recipientProfileId) {
      await updateWallpaper(
        `${loggedUserId}-${recipientProfileId}`,
        loggedUserId,
        wallpaperUrl
      );
    }
  };

  function closeZoomedImageViewer() {
    setZoomedImageUrl(null);
    setZoomScale(1);
    setZoomTranslate({ x: 0, y: 0 });
    zoomedImageDragRef.current = null;
  }

  function openZoomedImageViewer(imageUrl: string) {
    setZoomedImageUrl(imageUrl);
    setZoomScale(1);
    setZoomTranslate({ x: 0, y: 0 });
    zoomedImageDragRef.current = null;
  }

  function clampZoom(nextZoom: number) {
    return Math.max(1, Math.min(5, nextZoom));
  }

  function handleZoomWithDelta(delta: number) {
    setZoomScale((currentZoom) => clampZoom(currentZoom + delta));
  }

  useEffect(() => {
    let isCancelled = false;

    async function syncProfile() {
      const nextProfile = await getProfileByIdOrUserName({
        id: resolvedChatId,
        userName: state?.chat?.user ?? null,
      });

      if (!isCancelled) {
        if (nextProfile && resolvedChatId) {
          writeChatVisualCache(loggedUserId, resolvedChatId, {
            avatarUrl: nextProfile.avatarUrl,
            bannerType: nextProfile.bannerType,
            bannerValue: nextProfile.bannerValue,
            userName: nextProfile.userName,
          });
        }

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
  }, [loggedUserId, resolvedChatId, state?.chat?.user]);

  // Remover useEffect antigo que usa variáveis inexistentes

  useEffect(() => {
    if (!resolvedChatId || !isUuid(resolvedChatId)) {
      return;
    }

    const unsubscribe = subscribeToProfileVisual({
      onProfile: (updatedProfile) => {
        if (!resolvedChatId) {
          return;
        }

        writeChatVisualCache(loggedUserId, resolvedChatId, {
          avatarUrl: updatedProfile.avatarUrl,
          bannerType: updatedProfile.bannerType,
          bannerValue: updatedProfile.bannerValue,
          userName: updatedProfile.userName,
        });
        setProfile((currentProfile) => ({
          avatarUrl: updatedProfile.avatarUrl,
          bannerType: updatedProfile.bannerType,
          bannerValue: updatedProfile.bannerValue,
          bio: currentProfile?.bio ?? "",
          id: updatedProfile.id,
          userName: updatedProfile.userName,
        }));
      },
      profileId: resolvedChatId,
    });

    return () => {
      unsubscribe();
    };
  }, [loggedUserId, resolvedChatId]);

  const userName =
    profile?.userName ?? cachedVisual?.userName ?? state?.chat?.user ?? chatId ?? "user";
  const lastMessage = state?.chat?.lastMessage ?? DEFAULT_LAST_MESSAGE;
  const avatarUrl = profile?.avatarUrl ?? cachedVisual?.avatarUrl ?? state?.chat?.avatarUrl ?? "";
  const bannerType = profile?.bannerType ?? cachedVisual?.bannerType ?? state?.chat?.bannerType ?? null;
  const bannerValue = profile?.bannerValue ?? cachedVisual?.bannerValue ?? state?.chat?.bannerValue ?? "";
  const isAnimatedBannerPaused =
    isPauseAnimatedMediaEnabled && (bannerType === "video" || bannerType === "gif");
  const canToggleFollowCurrentUser = Boolean(
    loggedUserId && recipientProfileId && loggedUserId !== recipientProfileId,
  );

  const refreshCurrentUserFollowStatus = useCallback(async () => {
    if (!loggedUserId || !recipientProfileId || loggedUserId === recipientProfileId) {
      setIsFollowingCurrentUser(false);
      setIsCurrentUserFollowLoading(false);
      return;
    }

    setIsCurrentUserFollowLoading(true);

    try {
      const followedProfileIds = await getFollowedProfileIdsByTargets({
        followerProfileId: loggedUserId,
        targetProfileIds: [recipientProfileId],
      });

      setIsFollowingCurrentUser(followedProfileIds.includes(recipientProfileId));
    } catch {
      setIsFollowingCurrentUser(false);
    } finally {
      setIsCurrentUserFollowLoading(false);
    }
  }, [loggedUserId, recipientProfileId]);

  useEffect(() => {
    let isCancelled = false;

    refreshCurrentUserFollowStatus().catch(() => {
      if (!isCancelled) {
        setIsFollowingCurrentUser(false);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [refreshCurrentUserFollowStatus]);

  useEffect(() => {
    if (!loggedUserId || !recipientProfileId || loggedUserId === recipientProfileId) {
      setIsCurrentUserFollowRealtimeSubscribed(false);
      return;
    }

    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`direct_message_follow:${loggedUserId}:${recipientProfileId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          filter: `follower_profile_id=eq.${loggedUserId}`,
          schema: "public",
          table: "profile_follows",
        },
        (payload) => {
          const nextPayload = payload as {
            new?: { following_profile_id?: string };
            old?: { following_profile_id?: string };
          };
          const changedFollowingProfileId =
            nextPayload.new?.following_profile_id ??
            nextPayload.old?.following_profile_id ??
            "";

          if (changedFollowingProfileId === recipientProfileId) {
            void refreshCurrentUserFollowStatus();
          }
        },
      )
      .subscribe((status) => {
        setIsCurrentUserFollowRealtimeSubscribed(status === "SUBSCRIBED");
      });

    return () => {
      setIsCurrentUserFollowRealtimeSubscribed(false);
      void supabase.removeChannel(channel);
    };
  }, [loggedUserId, recipientProfileId, refreshCurrentUserFollowStatus]);

  useEffect(() => {
    if (
      !loggedUserId ||
      !recipientProfileId ||
      loggedUserId === recipientProfileId ||
      isCurrentUserFollowRealtimeSubscribed
    ) {
      return;
    }

    const pollInterval = window.setInterval(() => {
      void refreshCurrentUserFollowStatus();
    }, 1200);

    return () => {
      window.clearInterval(pollInterval);
    };
  }, [
    isCurrentUserFollowRealtimeSubscribed,
    loggedUserId,
    recipientProfileId,
    refreshCurrentUserFollowStatus,
  ]);

  useEffect(() => {
    if (!loggedUserId || !recipientProfileId) {
      setMessages(getInitialMessages(lastMessage));
      return;
    }

    let isCancelled = false;
    setMessageError(null);

    loadConversationMessages({
      profileAId: loggedUserId,
      profileBId: recipientProfileId,
    })
      .then((loadedMessages) => {
        if (isCancelled) {
          return;
        }

        if (loadedMessages.length === 0) {
          setMessages(getInitialMessages(lastMessage));
          setMediaLoadErrorByMessageId({});
          return;
        }

        setMediaLoadErrorByMessageId({});
        setMessages(loadedMessages.map((message) => mapMessageToBubble(message, loggedUserId)));
      })
      .catch(() => {
        if (isCancelled) {
          return;
        }

        setMessages(getInitialMessages(lastMessage));
        setMessageError("Nao foi possivel carregar as mensagens.");
      });

    return () => {
      isCancelled = true;
    };
  }, [lastMessage, loggedUserId, recipientProfileId]);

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

  useEffect(() => {
    if (!loggedUserId || !recipientProfileId) {
      return;
    }

    const unsubscribe = subscribeToConversationMessages({
      onDelete: (deletedMessageId) => {
        setMessages((currentMessages) =>
          currentMessages.filter((message) => message.id !== deletedMessageId),
        );
        setReplyingToMessageIds((currentReplyMessageIds) =>
          currentReplyMessageIds.filter((messageId) => messageId !== deletedMessageId),
        );
        setEditingMessageId((currentEditingMessageId) =>
          currentEditingMessageId === deletedMessageId ? null : currentEditingMessageId,
        );
        setPinnedMessageIds((currentPinnedMessageIds) =>
          currentPinnedMessageIds.filter((pinnedMessageId) => pinnedMessageId !== deletedMessageId),
        );
        setForwardingMessageId((currentForwardingMessageId) =>
          currentForwardingMessageId === deletedMessageId ? null : currentForwardingMessageId,
        );
      },
      onMessage: (nextMessage) => {
        clearMediaError(nextMessage.id);
        setMessages((currentMessages) =>
          mergeMessage(currentMessages, mapMessageToBubble(nextMessage, loggedUserId)),
        );
      },
      onStatus: (status) => {
        setIsRealtimeSubscribed(status === "SUBSCRIBED");
      },
      profileAId: loggedUserId,
      profileBId: recipientProfileId,
    });

    return () => {
      unsubscribe();
      setIsRealtimeSubscribed(false);
    };
  }, [loggedUserId, recipientProfileId]);

  useEffect(() => {
    if (!loggedUserId || !recipientProfileId || isRealtimeSubscribed) {
      return;
    }

    let isCancelled = false;
    const pollInterval = window.setInterval(() => {
      loadConversationMessages({
        profileAId: loggedUserId,
        profileBId: recipientProfileId,
      })
        .then((loadedMessages) => {
          if (isCancelled || loadedMessages.length === 0) {
            return;
          }

          setMessages((currentMessages) =>
            loadedMessages.reduce(
              (nextMessages, message) => {
                clearMediaError(message.id);
                return mergeMessage(nextMessages, mapMessageToBubble(message, loggedUserId));
              },
              currentMessages,
            ),
          );
        })
        .catch(() => {
          // Keep quiet in fallback polling.
        });
    }, 1200);

    return () => {
      isCancelled = true;
      window.clearInterval(pollInterval);
    };
  }, [isRealtimeSubscribed, loggedUserId, recipientProfileId]);

  useEffect(() => {
    if (!loggedUserId) {
      setFavoriteMessageIds([]);
      return;
    }

    const messageIds = messages
      .map((message) => message.id)
      .filter((messageId) => isUuid(messageId));

    if (messageIds.length === 0) {
      setFavoriteMessageIds([]);
      return;
    }

    let isCancelled = false;

    loadFavoriteMessageIds({
      messageIds,
      profileId: loggedUserId,
    })
      .then((favoriteIds) => {
        if (isCancelled) {
          return;
        }

        setFavoriteMessageIds(favoriteIds);
      })
      .catch(() => {
        if (!isCancelled) {
          setFavoriteMessageIds([]);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [loggedUserId, messages]);

  useEffect(() => {
    const messageIds = messages
      .map((message) => message.id)
      .filter((messageId) => isUuid(messageId));

    if (messageIds.length === 0) {
      setEditedMessageIds([]);
      return;
    }

    let isCancelled = false;

    loadEditedMessageIds({
      messageIds,
    })
      .then((nextEditedMessageIds) => {
        if (isCancelled) {
          return;
        }

        setEditedMessageIds(nextEditedMessageIds);
      })
      .catch(() => {
        if (!isCancelled) {
          setEditedMessageIds([]);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [messages]);

  const refreshConversationPins = useCallback(async () => {
    if (!loggedUserId || !recipientProfileId) {
      setPinnedMessageIds([]);
      return;
    }

    try {
      const pins = await loadConversationPins({
        profileAId: loggedUserId,
        profileBId: recipientProfileId,
      });
      const nextPinnedMessageIds = pins
        .map((pin) => (typeof pin.message_id === "string" ? pin.message_id.trim() : ""))
        .filter(Boolean);

      setPinnedMessageIds(nextPinnedMessageIds);
    } catch {
      setPinnedMessageIds([]);
    }
  }, [loggedUserId, recipientProfileId]);

  useEffect(() => {
    let isCancelled = false;

    refreshConversationPins()
      .then(() => {
        if (isCancelled) {
          return;
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setPinnedMessageIds([]);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [refreshConversationPins]);

  useEffect(() => {
    if (!loggedUserId || !recipientProfileId) {
      return;
    }

    const unsubscribe = subscribeToConversationPins({
      onUpdate: () => {
        void refreshConversationPins();
      },
      profileAId: loggedUserId,
      profileBId: recipientProfileId,
    });

    return () => {
      unsubscribe();
    };
  }, [loggedUserId, recipientProfileId, refreshConversationPins]);

  useEffect(() => {
    if (!forwardingMessageId) {
      setDebouncedForwardSearchQuery("");
      return;
    }

    const debounceTimeout = window.setTimeout(() => {
      setDebouncedForwardSearchQuery(forwardSearchQuery.trim());
    }, FORWARD_SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(debounceTimeout);
    };
  }, [forwardSearchQuery, forwardingMessageId]);

  useEffect(() => {
    if (!forwardingMessageId || !loggedUserId || !debouncedForwardSearchQuery) {
      setIsForwardSearchLoading(false);
      setForwardSearchError(null);
      setForwardSearchResults([]);
      return;
    }

    let isCancelled = false;
    setIsForwardSearchLoading(true);
    setForwardSearchError(null);

    searchProfilesByUserName(debouncedForwardSearchQuery, {
      excludeUserId: loggedUserId,
      limit: FORWARD_SEARCH_LIMIT,
    })
      .then((results) => {
        if (isCancelled) {
          return;
        }

        setForwardSearchResults(results);
      })
      .catch(() => {
        if (isCancelled) {
          return;
        }

        setForwardSearchResults([]);
        setForwardSearchError("Nao foi possivel buscar usuarios para encaminhar.");
      })
      .finally(() => {
        if (!isCancelled) {
          setIsForwardSearchLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [debouncedForwardSearchQuery, forwardingMessageId, loggedUserId]);

  useEffect(() => {
    if (!messageListRef.current) {
      return;
    }

    messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
      if (mediaRecorderRef.current && isRecording) {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (selectedMediaPreviewUrl) {
        URL.revokeObjectURL(selectedMediaPreviewUrl);
      }
    };
  }, [selectedMediaPreviewUrl]);

  useEffect(() => {
    if (replyingToMessageIds.length === 0) {
      return;
    }

    const availableMessageIds = new Set(messages.map((message) => message.id));
    setReplyingToMessageIds((currentReplyMessageIds) =>
      currentReplyMessageIds.filter((messageId) => availableMessageIds.has(messageId)),
    );
  }, [messages, replyingToMessageIds.length]);

  useEffect(() => {
    const availableMessageIds = new Set(messages.map((message) => message.id));

    setMediaLoadErrorByMessageId((currentState) => {
      const nextEntries = Object.entries(currentState).filter(([messageId]) =>
        availableMessageIds.has(messageId),
      );

      if (nextEntries.length === Object.keys(currentState).length) {
        return currentState;
      }

      return Object.fromEntries(nextEntries);
    });
  }, [messages]);

  useEffect(() => {
    if (!editingMessageId) {
      return;
    }

    if (!messages.some((message) => message.id === editingMessageId)) {
      setEditingMessageId(null);
    }
  }, [editingMessageId, messages]);

  useEffect(() => {
    const handleClickOutside = () => {
      setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    if (contextMenu.visible) {
      document.addEventListener('click', handleClickOutside);
      document.addEventListener('contextmenu', handleContextMenu);
    }

    return () => {
      document.removeEventListener('click', handleClickOutside);
      document.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [contextMenu.visible]);

  useEffect(() => {
    const handleClickOutside = () => {
      setChatContextMenu({ visible: false, x: 0, y: 0 });
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    if (chatContextMenu.visible) {
      document.addEventListener('click', handleClickOutside);
      document.addEventListener('contextmenu', handleContextMenu);
    }

    return () => {
      document.removeEventListener('click', handleClickOutside);
      document.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [chatContextMenu.visible]);

  useEffect(() => {
    if (!editHistoryMenu.visible) {
      return;
    }

    const handleClickOutside = () => {
      closeEditHistoryMenu();
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeEditHistoryMenu();
      }
    };

    document.addEventListener("click", handleClickOutside);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("click", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [editHistoryMenu.visible]);

  useEffect(() => {
    if (!contextMenu.visible) {
      if (favoriteScopeCloseTimeoutRef.current) {
        window.clearTimeout(favoriteScopeCloseTimeoutRef.current);
        favoriteScopeCloseTimeoutRef.current = null;
      }
      setIsFavoriteScopeMenuOpen(false);
      setFavoriteScopeMenuPosition(null);
    }
  }, [contextMenu.visible]);

  useEffect(() => {
    return () => {
      if (favoriteScopeCloseTimeoutRef.current) {
        window.clearTimeout(favoriteScopeCloseTimeoutRef.current);
        favoriteScopeCloseTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!contextMenu.visible || !isFavoriteScopeMenuOpen) {
      return;
    }

    const syncPosition = () => {
      updateFavoriteScopeMenuPosition();
    };

    syncPosition();
    window.addEventListener("resize", syncPosition);

    return () => {
      window.removeEventListener("resize", syncPosition);
    };
  }, [contextMenu.visible, contextMenu.x, contextMenu.y, isFavoriteScopeMenuOpen]);

  function closeEditHistoryMenu() {
    setEditHistoryMenu({
      entries: [],
      error: null,
      loading: false,
      messageId: null,
      visible: false,
      x: 0,
      y: 0,
    });
  }

  function closePinnedMessageContextMenu() {
    setPinnedMessageContextMenu({
      visible: false,
      x: 0,
      y: 0,
      messageId: null,
    });
  }

  useEffect(() => {
    if (!pinnedMessageContextMenu.visible) {
      return;
    }

    const handleClickOutside = () => {
      closePinnedMessageContextMenu();
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closePinnedMessageContextMenu();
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
  }, [pinnedMessageContextMenu.visible]);

  useEffect(() => {
    if (!currentUserContextMenu.visible) {
      return;
    }

    const handleClickOutside = () => {
      setCurrentUserContextMenu({ visible: false, x: 0, y: 0 });
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setCurrentUserContextMenu({ visible: false, x: 0, y: 0 });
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
  }, [currentUserContextMenu.visible]);

  function openViewProfileInChat() {
    navigate(`/view-profile-in-chat/${resolvedChatId ?? "user"}`, {
      state: {
        chat: {
          ...state?.chat,
          avatarUrl,
          bannerType,
          bannerValue,
          id: resolvedChatId ?? "user",
          user: userName,
        },
        userName,
      },
    });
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

  function openCurrentUserContextMenu(event: ReactMouseEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();

    const safePosition = getSafeContextMenuPosition(
      event.clientX,
      event.clientY,
      CURRENT_USER_CONTEXT_MENU_WIDTH,
      CURRENT_USER_CONTEXT_MENU_HEIGHT,
    );

    setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
    closePinnedMessageContextMenu();
    closeEditHistoryMenu();
    setIsFavoriteScopeMenuOpen(false);
    setFavoriteScopeMenuPosition(null);
    setCurrentUserContextMenu({
      visible: true,
      x: safePosition.x,
      y: safePosition.y,
    });
  }

  function updateFavoriteScopeMenuPosition() {
    const triggerRect = favoriteScopeTriggerRef.current?.getBoundingClientRect();

    if (!triggerRect) {
      return;
    }

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const preferredLeft =
      triggerRect.left - FAVORITE_SCOPE_SUBMENU_WIDTH - FAVORITE_SCOPE_SUBMENU_GAP;
    const fallbackLeft = triggerRect.right + FAVORITE_SCOPE_SUBMENU_GAP;
    const maxLeft =
      viewportWidth - FAVORITE_SCOPE_SUBMENU_WIDTH - CONTEXT_MENU_VIEWPORT_PADDING;
    const safeMaxLeft = Math.max(CONTEXT_MENU_VIEWPORT_PADDING, maxLeft);
    const canOpenOnLeft = preferredLeft >= CONTEXT_MENU_VIEWPORT_PADDING;
    const canOpenOnRight = fallbackLeft <= safeMaxLeft;
    let nextLeft = preferredLeft;

    if (!canOpenOnLeft && canOpenOnRight) {
      nextLeft = fallbackLeft;
    }

    nextLeft = Math.max(CONTEXT_MENU_VIEWPORT_PADDING, Math.min(nextLeft, safeMaxLeft));

    const preferredTop = triggerRect.top + triggerRect.height / 2 - FAVORITE_SCOPE_SUBMENU_HEIGHT / 2;
    const maxTop =
      viewportHeight - FAVORITE_SCOPE_SUBMENU_HEIGHT - CONTEXT_MENU_VIEWPORT_PADDING;
    const safeMaxTop = Math.max(CONTEXT_MENU_VIEWPORT_PADDING, maxTop);
    const nextTop = Math.max(CONTEXT_MENU_VIEWPORT_PADDING, Math.min(preferredTop, safeMaxTop));

    setFavoriteScopeMenuPosition({
      left: nextLeft,
      top: nextTop,
    });
  }

  function clearFavoriteScopeCloseTimeout() {
    if (favoriteScopeCloseTimeoutRef.current) {
      window.clearTimeout(favoriteScopeCloseTimeoutRef.current);
      favoriteScopeCloseTimeoutRef.current = null;
    }
  }

  function keepFavoriteScopeMenuOpen() {
    clearFavoriteScopeCloseTimeout();
    setIsFavoriteScopeMenuOpen(true);
  }

  function openFavoriteScopeMenu() {
    clearFavoriteScopeCloseTimeout();
    updateFavoriteScopeMenuPosition();
    setIsFavoriteScopeMenuOpen(true);
  }

  function scheduleFavoriteScopeMenuClose() {
    clearFavoriteScopeCloseTimeout();
    favoriteScopeCloseTimeoutRef.current = window.setTimeout(() => {
      setIsFavoriteScopeMenuOpen(false);
      setFavoriteScopeMenuPosition(null);
      favoriteScopeCloseTimeoutRef.current = null;
    }, FAVORITE_SCOPE_SUBMENU_CLOSE_DELAY_MS);
  }

  function closeFavoriteScopeMenu() {
    clearFavoriteScopeCloseTimeout();
    setIsFavoriteScopeMenuOpen(false);
    setFavoriteScopeMenuPosition(null);
  }

  async function toggleCurrentUserFollow() {
    if (!canToggleFollowCurrentUser || !loggedUserId || !recipientProfileId) {
      setCurrentUserContextMenu({ visible: false, x: 0, y: 0 });
      return;
    }

    setIsCurrentUserFollowLoading(true);

    try {
      if (isFollowingCurrentUser) {
        await unfollowProfile({
          followerProfileId: loggedUserId,
          followingProfileId: recipientProfileId,
        });
        setIsFollowingCurrentUser(false);
      } else {
        await followProfile({
          followerProfileId: loggedUserId,
          followingProfileId: recipientProfileId,
        });
        setIsFollowingCurrentUser(true);
      }

      setMessageError(null);
    } catch (error) {
      setMessageError(error instanceof Error ? error.message : "Falha ao atualizar follow.");
    } finally {
      setIsCurrentUserFollowLoading(false);
      setCurrentUserContextMenu({ visible: false, x: 0, y: 0 });
    }
  }

  function clearSelectedMedia() {
    pendingEditedMediaFileRef.current = null;
    setSelectedMediaFile(null);
    setSelectedMediaType(null);
    setSelectedMediaPreviewUrl((currentPreviewUrl) => {
      if (currentPreviewUrl) {
        URL.revokeObjectURL(currentPreviewUrl);
      }

      return null;
    });

    if (attachmentInputRef.current) {
      attachmentInputRef.current.value = "";
    }
  }

  function markMediaAsFailed(messageId: string) {
    if (!messageId) {
      return;
    }

    setMediaLoadErrorByMessageId((currentState) => {
      if (currentState[messageId]) {
        return currentState;
      }

      return {
        ...currentState,
        [messageId]: true,
      };
    });
  }

  function clearMediaError(messageId: string) {
    if (!messageId) {
      return;
    }

    setMediaLoadErrorByMessageId((currentState) => {
      if (!currentState[messageId]) {
        return currentState;
      }

      const { [messageId]: _removedEntry, ...nextState } = currentState;

      return nextState;
    });
  }

  function openAttachmentPicker() {
    if (editingMessageId) {
      setMessageError("Finalize a edicao da mensagem antes de anexar midia.");
      return;
    }

    attachmentInputRef.current?.click();
  }

  function handleAttachmentChange(event: ChangeEvent<HTMLInputElement>) {
    if (editingMessageId) {
      setMessageError("Nao e possivel anexar midia durante a edicao de mensagem.");
      event.target.value = "";
      return;
    }

    const selectedFile = event.target.files?.[0];

    if (!selectedFile) {
      return;
    }

    const detectedMediaType = inferAttachmentType(selectedFile);

    if (!detectedMediaType) {
      setMessageError("Formato invalido. Envie imagem, video, GIF ou audio.");
      event.target.value = "";
      return;
    }

    const previewUrl = URL.createObjectURL(selectedFile);

    setMessageError(null);
    setSelectedMediaFile(selectedFile);
    setSelectedMediaType(detectedMediaType);
    setSelectedMediaPreviewUrl((currentPreviewUrl) => {
      if (currentPreviewUrl) {
        URL.revokeObjectURL(currentPreviewUrl);
      }

      return previewUrl;
    });
    event.target.value = "";
  }

  function openImageEditor() {
    if (!selectedMediaPreviewUrl || selectedMediaType !== "image") {
      return;
    }

    setIsImageEditorOpen(true);
  }

  async function openImageEditorFromMediaUrl(mediaUrl: string, messageId: string) {
    try {
      const response = await fetch(mediaUrl);

      if (!response.ok) {
        throw new Error("Falha ao carregar imagem.");
      }

      const blob = await response.blob();
      const nextFile = new File([blob], `edited-${Date.now()}.png`, {
        type: blob.type || "image/png",
        lastModified: Date.now(),
      });
      const previewUrl = URL.createObjectURL(nextFile);

      setSelectedMediaFile(nextFile);
      setSelectedMediaType("image");
      setSelectedMediaPreviewUrl((currentPreviewUrl) => {
        if (currentPreviewUrl) {
          URL.revokeObjectURL(currentPreviewUrl);
        }

        return previewUrl;
      });
      setMessageError(null);
      setEditingMessageId(messageId);
      setIsImageEditorOpen(true);
    } catch {
      setMessageError("Nao foi possivel abrir a imagem para edicao.");
    }
  }

  function closeImageEditor() {
    setIsImageEditorOpen(false);
  }

  async function applyImageEditorChanges(blob: Blob, sendAfterApply = false) {
    const currentFile = selectedMediaFile;

    if (!currentFile || selectedMediaType !== "image") {
      closeImageEditor();
      return;
    }

    const nextFile = new File([blob], currentFile.name.replace(/\.[^/.]+$/, "") + ".png", {
      type: "image/png",
      lastModified: Date.now(),
    });
    const previewUrl = URL.createObjectURL(nextFile);
    pendingEditedMediaFileRef.current = nextFile;

    setSelectedMediaFile(nextFile);
    setSelectedMediaType("image");
    setSelectedMediaPreviewUrl((currentPreviewUrl) => {
      if (currentPreviewUrl) {
        URL.revokeObjectURL(currentPreviewUrl);
      }

      return previewUrl;
    });
    closeImageEditor();

    if (sendAfterApply) {
      window.setTimeout(() => {
        messageFormRef.current?.requestSubmit();
      }, 0);
    }
  }

  function handleContextMenu(event: React.MouseEvent, messageId: string) {
    event.preventDefault();
    event.stopPropagation();
    closeChatContextMenu();
    setCurrentUserContextMenu({ visible: false, x: 0, y: 0 });
    closePinnedMessageContextMenu();
    closeEditHistoryMenu();
    setIsFavoriteScopeMenuOpen(false);
    setFavoriteScopeMenuPosition(null);
    const contextMessage = messages.find((message) => message.id === messageId);
    const actionCount = 5 + (contextMessage?.side === "right" ? 2 : 0);
    const contextMenuHeight =
      actionCount * MESSAGE_CONTEXT_MENU_ITEM_HEIGHT + MESSAGE_CONTEXT_MENU_PADDING;
    const safePosition = getSafeContextMenuPosition(
      event.clientX,
      event.clientY,
      MESSAGE_CONTEXT_MENU_WIDTH,
      contextMenuHeight,
    );

    setContextMenu({
      visible: true,
      x: safePosition.x,
      y: safePosition.y,
      messageId,
    });
  }

  function handlePinnedItemContextMenu(event: React.MouseEvent, messageId: string) {
    event.preventDefault();
    event.stopPropagation();

    const safePosition = getSafeContextMenuPosition(
      event.clientX,
      event.clientY,
      PINNED_CONTEXT_MENU_WIDTH,
      PINNED_CONTEXT_MENU_HEIGHT,
    );

    setCurrentUserContextMenu({ visible: false, x: 0, y: 0 });
    setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
    closeEditHistoryMenu();
    setIsFavoriteScopeMenuOpen(false);
    setFavoriteScopeMenuPosition(null);
    setPinnedMessageContextMenu({
      visible: true,
      x: safePosition.x,
      y: safePosition.y,
      messageId,
    });
  }

  async function openEditHistoryMenu(
    event: ReactMouseEvent<HTMLButtonElement>,
    messageId: string,
  ) {
    event.preventDefault();
    event.stopPropagation();

    const safePosition = getSafeContextMenuPosition(
      event.clientX,
      event.clientY,
      EDIT_HISTORY_MENU_WIDTH,
      EDIT_HISTORY_MENU_HEIGHT,
    );

    setCurrentUserContextMenu({ visible: false, x: 0, y: 0 });
    setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
    closePinnedMessageContextMenu();
    setIsFavoriteScopeMenuOpen(false);
    setFavoriteScopeMenuPosition(null);
    setEditHistoryMenu({
      entries: [],
      error: null,
      loading: true,
      messageId,
      visible: true,
      x: safePosition.x,
      y: safePosition.y,
    });

    try {
      const nextHistoryEntries = await loadMessageEditHistory({
        limit: EDIT_HISTORY_LIMIT,
        messageId,
      });

      setEditHistoryMenu((currentState) => {
        if (!currentState.visible || currentState.messageId !== messageId) {
          return currentState;
        }

        return {
          ...currentState,
          entries: nextHistoryEntries,
          error: null,
          loading: false,
        };
      });
    } catch (error) {
      setEditHistoryMenu((currentState) => {
        if (!currentState.visible || currentState.messageId !== messageId) {
          return currentState;
        }

        return {
          ...currentState,
          entries: [],
          error:
            error instanceof Error
              ? error.message
              : "Nao foi possivel carregar o historico de edicao.",
          loading: false,
        };
      });
    }
  }

  function closeForwardModal() {
    setForwardingMessageId(null);
    setForwardSearchQuery("");
    setDebouncedForwardSearchQuery("");
    setForwardSearchResults([]);
    setForwardSearchError(null);
    setIsForwardSearchLoading(false);
    setIsForwardingMessage(false);
  }

  async function copyMessageContent(messageId: string) {
    const messageToCopy = messages.find((message) => message.id === messageId);

    if (!messageToCopy) {
      setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
      return;
    }

    const textToCopy =
      getMessageTextToRender(messageToCopy) ||
      (messageToCopy.mediaUrl ? messageToCopy.mediaUrl : "");

    if (!textToCopy) {
      setMessageError("Nada para copiar nessa mensagem.");
      setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
      return;
    }

    try {
      await navigator.clipboard.writeText(textToCopy);
      setMessageError("Mensagem copiada.");
    } catch {
      setMessageError("Nao foi possivel copiar essa mensagem.");
    } finally {
      setIsFavoriteScopeMenuOpen(false);
      setFavoriteScopeMenuPosition(null);
      setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
    }
  }

  function startForwardMessage(messageId: string) {
    if (!messageId) {
      return;
    }

    setForwardingMessageId(messageId);
    setForwardSearchQuery("");
    setDebouncedForwardSearchQuery("");
    setForwardSearchResults([]);
    setForwardSearchError(null);
    setIsForwardSearchLoading(false);
    setIsForwardingMessage(false);
    setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
  }

  async function forwardMessageToProfile(profileToForward: SearchProfileResult) {
    if (!loggedUserId || !forwardingMessageId) {
      return;
    }

    const messageToForward = messages.find((message) => message.id === forwardingMessageId);

    if (!messageToForward) {
      setForwardSearchError("Nao foi possivel localizar a mensagem para encaminhar.");
      return;
    }

    const forwardPayload = getForwardMessagePayload(messageToForward);

    if (!forwardPayload) {
      setForwardSearchError("Mensagem invalida para encaminhamento.");
      return;
    }

    setIsForwardingMessage(true);
    setForwardSearchError(null);

    try {
      await sendConversationMessage({
        body: forwardPayload.body,
        mediaUrl: forwardPayload.mediaUrl,
        messageType: forwardPayload.messageType,
        recipientProfileId: profileToForward.id,
        senderProfileId: loggedUserId,
      });

      setMessageError(`Mensagem encaminhada para @${profileToForward.username}.`);
      closeForwardModal();
    } catch (error) {
      setForwardSearchError(error instanceof Error ? error.message : "Falha ao encaminhar mensagem.");
    } finally {
      setIsForwardingMessage(false);
    }
  }

  async function toggleFavoriteMessage(messageId: string) {
    if (!loggedUserId || !messageId) {
      return;
    }

    const isFavorite = favoriteMessageIds.includes(messageId);

    try {
      if (isFavorite) {
        await removeMessageFavorite({
          messageId,
          profileId: loggedUserId,
        });
        setFavoriteMessageIds((currentFavorites) =>
          currentFavorites.filter((favoriteId) => favoriteId !== messageId),
        );
      } else {
        await addMessageFavorite({
          messageId,
          profileId: loggedUserId,
        });
        setFavoriteMessageIds((currentFavorites) => {
          if (currentFavorites.includes(messageId)) {
            return currentFavorites;
          }

          return [...currentFavorites, messageId];
        });
      }

      setMessageError(null);
    } catch (error) {
      setMessageError(
        error instanceof Error ? error.message : "Falha ao atualizar favorito da mensagem.",
      );
    } finally {
      setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
    }
  }

  async function favoriteMessageForAll(messageId: string) {
    if (!loggedUserId || !messageId) {
      return;
    }

    try {
      await addMessageFavoriteForAll({
        messageId,
        requesterProfileId: loggedUserId,
      });

      setFavoriteMessageIds((currentFavorites) => {
        if (currentFavorites.includes(messageId)) {
          return currentFavorites;
        }

        return [...currentFavorites, messageId];
      });
      setMessageError(null);
    } catch (error) {
      setMessageError(
        error instanceof Error ? error.message : "Falha ao atualizar favorito da mensagem.",
      );
    } finally {
      setIsFavoriteScopeMenuOpen(false);
      setFavoriteScopeMenuPosition(null);
      setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
    }
  }

  async function togglePinnedMessage(messageId: string) {
    if (!loggedUserId || !recipientProfileId || !messageId) {
      return;
    }

    try {
      if (pinnedMessageIds.includes(messageId)) {
        await removeConversationPin({
          messageId,
          profileAId: loggedUserId,
          profileBId: recipientProfileId,
        });
        setPinnedMessageIds((currentPinnedMessageIds) =>
          currentPinnedMessageIds.filter((pinnedMessageId) => pinnedMessageId !== messageId),
        );
      } else {
        await addConversationPin({
          messageId,
          pinnedByProfileId: loggedUserId,
          profileAId: loggedUserId,
          profileBId: recipientProfileId,
        });
        setPinnedMessageIds((currentPinnedMessageIds) => {
          if (currentPinnedMessageIds.includes(messageId)) {
            return currentPinnedMessageIds;
          }

          return [messageId, ...currentPinnedMessageIds];
        });
      }

      setMessageError(null);
    } catch (error) {
      setMessageError(
        error instanceof Error ? error.message : "Falha ao atualizar mensagem fixada.",
      );
    } finally {
      setIsFavoriteScopeMenuOpen(false);
      setFavoriteScopeMenuPosition(null);
      setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
    }
  }

  async function removePinnedMessageFromBanner(messageId: string) {
    if (!loggedUserId || !recipientProfileId || !messageId) {
      closePinnedMessageContextMenu();
      return;
    }

    try {
      await removeConversationPin({
        messageId,
        profileAId: loggedUserId,
        profileBId: recipientProfileId,
      });
      setPinnedMessageIds((currentPinnedMessageIds) =>
        currentPinnedMessageIds.filter((pinnedMessageId) => pinnedMessageId !== messageId),
      );
      setMessageError(null);
    } catch (error) {
      setMessageError(
        error instanceof Error ? error.message : "Falha ao remover mensagem fixada.",
      );
    } finally {
      closePinnedMessageContextMenu();
    }
  }

  async function deleteMessage(messageId: string) {
    if (!loggedUserId) {
      setMessageError("Você precisa estar logado para apagar mensagens.");
      return;
    }

    try {
      await deleteConversationMessage({
        messageId,
        senderProfileId: loggedUserId,
      });

      setMessages((currentMessages) =>
        currentMessages.filter((message) => message.id !== messageId)
      );
      setReplyingToMessageIds((currentReplyMessageIds) =>
        currentReplyMessageIds.filter((currentMessageId) => currentMessageId !== messageId),
      );
      setEditingMessageId((currentEditingMessageId) =>
        currentEditingMessageId === messageId ? null : currentEditingMessageId,
      );
      setPinnedMessageIds((currentPinnedMessageIds) =>
        currentPinnedMessageIds.filter((pinnedMessageId) => pinnedMessageId !== messageId),
      );
      setForwardingMessageId((currentForwardingMessageId) =>
        currentForwardingMessageId === messageId ? null : currentForwardingMessageId,
      );
    } catch (error) {
      setMessageError("Falha ao apagar mensagem. Você só pode apagar suas próprias mensagens.");
    } finally {
      setIsFavoriteScopeMenuOpen(false);
      setFavoriteScopeMenuPosition(null);
      setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
    }
  }

  function toggleReplyMessage(messageId: string) {
    if (!messageId) {
      return;
    }

    if (!isUuid(messageId)) {
      setMessageError("Nao e possivel responder essa mensagem.");
      setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
      return;
    }

    setReplyingToMessageIds((currentReplyMessageIds) => {
      if (currentReplyMessageIds.includes(messageId)) {
        return currentReplyMessageIds.filter((currentMessageId) => currentMessageId !== messageId);
      }

      if (currentReplyMessageIds.length >= MAX_REPLY_REFERENCES) {
        setMessageError("Limite de respostas atingido para a mesma mensagem.");
        return currentReplyMessageIds;
      }

      return [...currentReplyMessageIds, messageId];
    });
    setEditingMessageId(null);
    setMessageError(null);
    setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
  }

  function startEditMessage(messageId: string) {
    if (!messageId) {
      return;
    }

    const selectedMessage = messages.find((message) => message.id === messageId);

    if (!selectedMessage) {
      setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
      return;
    }

    if (selectedMessage.side !== "right") {
      setMessageError("Voce so pode editar mensagens enviadas por voce.");
      setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
      return;
    }

    setEditingMessageId(selectedMessage.id);
    setMessageInput(selectedMessage.text);
    setReplyingToMessageIds([]);
    clearSelectedMedia();
    setMessageError(null);
    setContextMenu({ visible: false, x: 0, y: 0, messageId: null });
  }

  function cancelEditMessage() {
    setEditingMessageId(null);
    setMessageInput("");
  }

  function removeReplyMessage(messageId: string) {
    setReplyingToMessageIds((currentReplyMessageIds) =>
      currentReplyMessageIds.filter((currentMessageId) => currentMessageId !== messageId),
    );
  }

  function cancelReplyMessage() {
    setReplyingToMessageIds([]);
  }

  function startRecording() {
    if (editingMessageId) {
      setMessageError("Finalize a edicao da mensagem antes de gravar audio.");
      return;
    }

    if (!loggedUserId || !recipientProfileId) {
      setMessageError("Voce precisa estar logado para gravar audios.");
      return;
    }

    setMessageError(null);

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        const preferredAudioMimeType = getPreferredAudioMimeType();
        const mediaRecorder = preferredAudioMimeType
          ? new MediaRecorder(stream, { mimeType: preferredAudioMimeType })
          : new MediaRecorder(stream);
        mediaRecorderRef.current = mediaRecorder;

        const audioChunks: Blob[] = [];

        mediaRecorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            audioChunks.push(event.data);
          }
        };

        mediaRecorder.onstop = async () => {
          if (audioChunks.length === 0) {
            setMessageError("Falha ao enviar audio vazio.");
            stream.getTracks().forEach((track) => track.stop());
            return;
          }

          const recorderMimeType =
            mediaRecorder.mimeType || preferredAudioMimeType || "audio/webm";
          const normalizedAudioMimeType = normalizeMimeType(recorderMimeType) || "audio/webm";
          const audioFileName = getAudioFileNameByMimeType(normalizedAudioMimeType);
          const audioBlob = new Blob(audioChunks, { type: normalizedAudioMimeType });
          const audioFile = new File([audioBlob], audioFileName, { type: normalizedAudioMimeType });

          try {
            const uploadedMedia = await uploadDirectMessageMedia({
              file: audioFile,
              recipientProfileId,
              senderProfileId: loggedUserId,
            });

            const createdMessage = await sendConversationMessage({
              body: "Audio",
              mediaUrl: uploadedMedia.mediaUrl,
              messageType: uploadedMedia.mediaType,
              recipientProfileId,
              replyToMessageIds: replyingToMessageIds,
              senderProfileId: loggedUserId,
            });

            setMessages((currentMessages) =>
              mergeMessage(currentMessages, mapMessageToBubble(createdMessage, loggedUserId)),
            );
            setReplyingToMessageIds([]);
          } catch (error) {
            setMessageError(error instanceof Error ? error.message : "Falha ao enviar audio.");
          }

          stream.getTracks().forEach((track) => track.stop());
        };

        mediaRecorder.start();
        setIsRecording(true);
        setRecordingTime(0);

        recordingTimerRef.current = setInterval(() => {
          setRecordingTime((prev) => prev + 1);
        }, 1000);
      })
      .catch(() => {
        setMessageError("Nao foi possivel acessar o microfone. Verifique as permissoes.");
      });
  }

  function stopRecording() {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);

      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      setRecordingTime(0);
    }
  }

  function toggleRecording() {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }

  function formatRecordingTime(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  async function handleSendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextMessageBody = messageInput.trim().slice(0, MAX_MESSAGE_LENGTH);
    const effectiveSelectedMediaFile = pendingEditedMediaFileRef.current ?? selectedMediaFile;
    const hasSelectedMedia = Boolean(effectiveSelectedMediaFile && selectedMediaType);
    const isEditingMessage = Boolean(editingMessageId);

    if (!loggedUserId || !recipientProfileId) {
      return;
    }

    if (isEditingMessage) {
      if (!nextMessageBody && !hasSelectedMedia) {
        return;
      }
    } else if (!nextMessageBody && !hasSelectedMedia) {
      return;
    }

    setIsSendingMessage(true);
    setMessageError(null);

    try {
      if (isEditingMessage && editingMessageId) {
        let uploadedMediaUrl: string | null = null;
        let uploadedMediaType: DirectMessageMediaType | null = null;

        if (effectiveSelectedMediaFile && selectedMediaType) {
          const uploadedMedia = await uploadDirectMessageMedia({
            file: effectiveSelectedMediaFile,
            recipientProfileId,
            senderProfileId: loggedUserId,
          });

          uploadedMediaType = uploadedMedia.mediaType;
          uploadedMediaUrl = uploadedMedia.mediaUrl;
        }

        const updatedMessage = await updateConversationMessage({
          body: nextMessageBody,
          mediaUrl: uploadedMediaUrl,
          messageType: uploadedMediaType,
          messageId: editingMessageId,
          senderProfileId: loggedUserId,
        });

        setMessages((currentMessages) =>
          mergeMessage(currentMessages, mapMessageToBubble(updatedMessage, loggedUserId)),
        );
        clearMediaError(updatedMessage.id);
        setEditingMessageId(null);
        setReplyingToMessageIds([]);
        setMessageInput("");
        pendingEditedMediaFileRef.current = null;
        clearSelectedMedia();

        return;
      }

      let uploadedMediaUrl: string | null = null;
      let uploadedMediaType: DirectMessageMediaType | null = null;

      if (effectiveSelectedMediaFile && selectedMediaType) {
        const uploadedMedia = await uploadDirectMessageMedia({
          file: effectiveSelectedMediaFile,
          recipientProfileId,
          senderProfileId: loggedUserId,
        });

        uploadedMediaType = uploadedMedia.mediaType;
        uploadedMediaUrl = uploadedMedia.mediaUrl;
      }

      const createdMessage = await sendConversationMessage({
        body: nextMessageBody,
        mediaUrl: uploadedMediaUrl,
        messageType: uploadedMediaType ?? "text",
        recipientProfileId,
        replyToMessageIds: replyingToMessageIds,
        senderProfileId: loggedUserId,
      });

      setMessages((currentMessages) =>
        mergeMessage(currentMessages, mapMessageToBubble(createdMessage, loggedUserId)),
      );
      setReplyingToMessageIds([]);
      setMessageInput("");
      pendingEditedMediaFileRef.current = null;
      clearSelectedMedia();
    } catch (error) {
      setMessageError(error instanceof Error ? error.message : "Falha ao enviar mensagem.");
    } finally {
      setIsSendingMessage(false);
    }
  }

  const canSendMessage =
    (editingMessageId
      ? messageInput.trim().length > 0 || Boolean(selectedMediaFile)
      : messageInput.trim().length > 0 || Boolean(selectedMediaFile)) &&
    !isSendingMessage &&
    Boolean(loggedUserId) &&
    Boolean(recipientProfileId);
  const editedMessageIdSet = useMemo(() => new Set(editedMessageIds), [editedMessageIds]);
  const messagesById = useMemo(
    () => new Map(messages.map((message) => [message.id, message])),
    [messages],
  );
  const editingMessage = editingMessageId ? messagesById.get(editingMessageId) ?? null : null;
  const replyingToMessages = useMemo(
    () =>
      replyingToMessageIds
        .map((messageId) => messagesById.get(messageId) ?? null)
        .filter((message): message is DirectMessage => Boolean(message)),
    [messagesById, replyingToMessageIds],
  );
  const contextMenuMessage = contextMenu.messageId ? messagesById.get(contextMenu.messageId) ?? null : null;
  const isContextMessageSelectedForReply = contextMenu.messageId
    ? replyingToMessageIds.includes(contextMenu.messageId)
    : false;
  const isContextMessageFavorited = contextMenu.messageId
    ? favoriteMessageIds.includes(contextMenu.messageId)
    : false;
  const isContextMessagePinned = contextMenu.messageId
    ? pinnedMessageIds.includes(contextMenu.messageId)
    : false;
  const canEditContextMessage = Boolean(
    contextMenuMessage &&
    contextMenuMessage.side === "right",
  );
  const canDeleteContextMessage = Boolean(
    contextMenuMessage &&
    contextMenuMessage.side === "right",
  );
  const pinnedMessages = pinnedMessageIds
    .map((pinnedMessageId) => messagesById.get(pinnedMessageId) ?? null)
    .filter((message): message is DirectMessage => Boolean(message));
  const forwardingMessage = forwardingMessageId
    ? messagesById.get(forwardingMessageId) ?? null
    : null;

  return (
    <main className="direct-message-page" style={getDirectMessagePageStyle(wallpaperUrl)}>
      <EdgeBackButton ariaLabel="Voltar" enableEscape={false} fallbackPath="/" />
      <header className="direct-message-header">
        <div className="ChatCurrentStoryUser">
          {Array.from({ length: storyIndicatorsCount }).map((_, index) => (
            <button
              aria-label={`Abrir story ${index + 1}`}
              className="ChatCurrentStoryIndicator"
              key={`direct-message-story-indicator-${index}`}
              onClick={() => openStoryAtIndex(index)}
              type="button"
            />
          ))}
        </div>
        <div
          className="CurrentUser"
          onClick={openViewProfileInChat}
          onContextMenu={openCurrentUserContextMenu}
          style={
            bannerType &&
              bannerValue &&
              bannerType !== "video" &&
              !(isPauseAnimatedMediaEnabled && bannerType === "gif")
              ? bannerType === "color"
                ? { backgroundColor: bannerValue }
                : {
                  backgroundImage: `url(${bannerValue})`,
                  backgroundPosition: "center",
                  backgroundSize: "cover",
                }
              : undefined
          }
        >
          {bannerType === "video" && bannerValue && !isAnimatedBannerPaused ? (
            <video
              autoPlay
              className="CurrentUserBannerVideo"
              loop
              muted
              playsInline
              src={bannerValue}
            />
          ) : null}
          {bannerType && bannerValue && !isAnimatedBannerPaused ? (
            <span aria-hidden="true" className="CurrentUserBannerOverlay" />
          ) : null}
          {avatarUrl ? (
            <img
              alt={`Avatar de @${userName}`}
              className="CurrentUserAvatar"
              src={avatarUrl}
            />
          ) : (
            <span className="CurrentUserAvatar CurrentUserAvatarFallback">
              {getAvatarText(userName)}
            </span>
          )}
          <span className="CurrentUserName">@{userName}</span>
        </div>
      </header>

      <section
        className="direct-message-body"
        ref={messageListRef}
        onContextMenu={handleChatContextMenu}
      >
        {pinnedMessageIds.length > 0 ? (
          <div className="direct-message-pinned-banner">
            {pinnedMessageIds.map((pinnedMessageId) => {
              const pinnedMessage =
                pinnedMessages.find((message) => message.id === pinnedMessageId) ?? null;

              return (
                <div
                  className="direct-message-pinned-item"
                  key={`pinned-${pinnedMessageId}`}
                  onContextMenu={(event) => {
                    handlePinnedItemContextMenu(event, pinnedMessageId);
                  }}
                >
                  <MdOutlinePushPin className="direct-message-pinned-icon" />
                  <div className="direct-message-pinned-content">
                    <span className="direct-message-pinned-text">
                      {pinnedMessage
                        ? `${getMessageSenderLabel(pinnedMessage, userName)}: ${getReplyPreviewText(pinnedMessage)}`
                        : "Mensagem indisponivel"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
        <div className="direct-message-list">
          {messages.map((message) => (
            (() => {
              const hasReplyPreview = message.replyToMessageIds.length > 0;
              const mediaHasError = Boolean(mediaLoadErrorByMessageId[message.id]);
              const hasMediaUrl = Boolean(message.mediaType && message.mediaUrl);
              const isAnimatedMessagePaused =
                isPauseAnimatedMediaEnabled && isAnimatedMediaType(message.mediaType);
              const shouldRenderMedia = hasMediaUrl && !mediaHasError && !isAnimatedMessagePaused;
              const shouldRenderMediaFallback = Boolean(message.mediaType) && !shouldRenderMedia;
              const hasMediaBlock = shouldRenderMedia || shouldRenderMediaFallback;
              const hasAudioBlock = hasMediaBlock && message.mediaType === "audio";
              const messageText = getMessageTextToRender(message);
              const isVisualMedia =
                message.mediaType === "image" ||
                message.mediaType === "gif" ||
                message.mediaType === "video";
              const shouldRenderTextInsideMedia =
                Boolean(messageText) && shouldRenderMedia && isVisualMedia;
              const shouldRenderText = Boolean(messageText) && !shouldRenderTextInsideMedia;
              const isMessageEdited = editedMessageIdSet.has(message.id);

              if (!hasReplyPreview && !hasMediaBlock && !shouldRenderText) {
                return null;
              }

              return (
                <div
                  className={`direct-message-item direct-message-item--${message.side}`}
                  key={message.id}
                >
                  <article
                    className={`direct-message-bubble direct-message-bubble--${message.side}${hasMediaBlock ? " direct-message-bubble--with-media" : ""
                      }${hasAudioBlock ? " direct-message-bubble--audio" : ""}`}
                    onContextMenu={(e) => handleContextMenu(e, message.id)}
                    style={{ cursor: "context-menu" }}
                  >
                    {hasReplyPreview ? (
                      <div className="direct-message-replied-preview-list">
                        {message.replyToMessageIds.map((replyMessageId, index) => {
                          const repliedMessage = messagesById.get(replyMessageId);

                          return (
                            <div
                              className="direct-message-replied-preview"
                              key={`${message.id}-reply-${replyMessageId}-${index}`}
                            >
                              <span className="direct-message-replied-author">
                                {repliedMessage
                                  ? getMessageSenderLabel(repliedMessage, userName)
                                  : "Mensagem original"}
                              </span>
                              <span className="direct-message-replied-text">
                                {repliedMessage
                                  ? getReplyPreviewText(repliedMessage)
                                  : "Mensagem indisponivel"}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                    {shouldRenderMedia ? (
                      <div className="direct-message-media-content">
                        {message.mediaType === "audio" ? (
                          <audio
                            className="direct-message-audio"
                            controls
                            onCanPlay={() => clearMediaError(message.id)}
                            onError={() => markMediaAsFailed(message.id)}
                            src={message.mediaUrl ?? undefined}
                          />
                        ) : message.mediaType === "video" ? (
                          <video
                            className="direct-message-media"
                            controls
                            onCanPlay={() => clearMediaError(message.id)}
                            onError={() => markMediaAsFailed(message.id)}
                            playsInline
                            src={message.mediaUrl ?? undefined}
                          />
                        ) : (
                          <img
                            alt="Midia anexada"
                            className="direct-message-media"
                            onClick={() => {
                              if (message.mediaUrl) {
                                openZoomedImageViewer(message.mediaUrl);
                              }
                            }}
                            onError={() => markMediaAsFailed(message.id)}
                            onLoad={() => clearMediaError(message.id)}
                            src={message.mediaUrl ?? undefined}
                          />
                        )}
                        {message.side === "right" &&
                        message.mediaType === "image" &&
                        message.mediaUrl ? (
                          <button
                            className="direct-message-media-edit-button"
                            onClick={() => {
                              void openImageEditorFromMediaUrl(
                                message.mediaUrl as string,
                                message.id,
                              );
                            }}
                            type="button"
                          >
                            <GoPencil />
                          </button>
                        ) : null}
                        {shouldRenderTextInsideMedia ? (
                          <span className="direct-message-media-caption">{messageText}</span>
                        ) : null}
                      </div>
                    ) : null}
                    {shouldRenderMediaFallback ? (
                      <div className="direct-message-media-fallback">
                        {message.mediaType
                          ? isAnimatedMessagePaused
                            ? `${getFallbackMediaLabel(message.mediaType)} pausado para otimizar.`
                            : `${getFallbackMediaLabel(message.mediaType)} indisponivel`
                          : "Midia indisponivel"}
                      </div>
                    ) : null}
                    {shouldRenderText ? <p>{messageText}</p> : null}
                    {favoriteMessageIds.includes(message.id) ? (
                      <FaStar className="direct-message-favorite-indicator" />
                    ) : null}
                  </article>
                  {message.side === "right" && isMessageEdited ? (
                    <button
                      className="direct-message-edited-trigger"
                      onClick={(event) => {
                        void openEditHistoryMenu(event, message.id);
                      }}
                      type="button"
                    >
                      editada
                    </button>
                  ) : null}
                </div>
              );
            })()
          ))}
        </div>
      </section>
      {messageError ? <p className="direct-message-status">{messageError}</p> : null}

      {selectedMediaPreviewUrl && selectedMediaType ? (
        <div className="direct-message-attachment-preview">
          {selectedMediaType === "audio" ? (
            <audio
              className="direct-message-attachment-preview-audio"
              controls
              src={selectedMediaPreviewUrl}
            />
          ) : isPauseAnimatedMediaEnabled && isAnimatedMediaType(selectedMediaType) ? (
            <div className="direct-message-media-fallback">
              {`${getFallbackMediaLabel(selectedMediaType)} pausado para otimizar.`}
            </div>
          ) : selectedMediaType === "video" ? (
            <video
              className="direct-message-attachment-preview-media"
              controls
              playsInline
              src={selectedMediaPreviewUrl}
            />
          ) : (
            <div className="direct-message-attachment-preview-image-wrapper">
              <img
                alt="Preview do anexo"
                className="direct-message-attachment-preview-media"
                src={selectedMediaPreviewUrl}
              />
              <button
                className="direct-message-attachment-edit-icon"
                onClick={openImageEditor}
                type="button"
              >
                <GoPencil />
              </button>
            </div>
          )}
          <button
            className="direct-message-attachment-clear"
            onClick={clearSelectedMedia}
            type="button"
          >
            Remover anexo
          </button>
        </div>
      ) : null}

      <ImageEditorModal
        imageUrl={selectedMediaType === "image" ? selectedMediaPreviewUrl : null}
        isOpen={isImageEditorOpen && selectedMediaType === "image"}
        onApply={(blob, sendAfterApply) => {
          void applyImageEditorChanges(blob, sendAfterApply);
        }}
        onClose={closeImageEditor}
      />

      {editingMessage ? (
        <div className="direct-message-edit-preview">
          <div className="direct-message-edit-content">
            <span className="direct-message-edit-author">Editando mensagem</span>
            <span className="direct-message-edit-text">{getReplyPreviewText(editingMessage)}</span>
          </div>
          <button
            className="direct-message-edit-cancel"
            onClick={cancelEditMessage}
            type="button"
          >
            Cancelar
          </button>
        </div>
      ) : null}

      {replyingToMessages.length > 0 ? (
        <div className="direct-message-reply-preview">
          <div className="direct-message-reply-content">
            <span className="direct-message-reply-author">
              Respondendo {replyingToMessages.length} mensagem
              {replyingToMessages.length > 1 ? "s" : ""}
            </span>
            <div className="direct-message-reply-selected-list">
              {replyingToMessages.map((replyMessage) => (
                <div className="direct-message-reply-selected-item" key={`replying-${replyMessage.id}`}>
                  <span className="direct-message-reply-text">
                    {getMessageSenderLabel(replyMessage, userName)}: {getReplyPreviewText(replyMessage)}
                  </span>
                  <button
                    className="direct-message-reply-remove"
                    onClick={() => removeReplyMessage(replyMessage.id)}
                    type="button"
                  >
                    x
                  </button>
                </div>
              ))}
            </div>
          </div>
          <button
            className="direct-message-reply-cancel"
            onClick={cancelReplyMessage}
            type="button"
          >
            Cancelar
          </button>
        </div>
      ) : null}

      {forwardingMessageId ? (
        <div
          className="direct-message-forward-backdrop"
          onClick={closeForwardModal}
          role="presentation"
        >
          <div
            className="direct-message-forward-modal"
            onClick={(event) => {
              event.stopPropagation();
            }}
            role="presentation"
          >
            <div className="direct-message-forward-header">
              <strong className="direct-message-forward-title">Encaminhar mensagem</strong>
              <button
                className="direct-message-forward-close"
                onClick={closeForwardModal}
                type="button"
              >
                Fechar
              </button>
            </div>
            <p className="direct-message-forward-preview">
              {forwardingMessage
                ? getReplyPreviewText(forwardingMessage)
                : "Selecione para onde encaminhar."}
            </p>
            <input
              className="direct-message-forward-input"
              onChange={(event) => {
                setForwardSearchQuery(event.target.value);
              }}
              placeholder="Buscar usuario para encaminhar"
              type="text"
              value={forwardSearchQuery}
            />
            <div className="direct-message-forward-results">
              {isForwardSearchLoading ? (
                <p className="direct-message-forward-status">Buscando usuarios...</p>
              ) : null}
              {!isForwardSearchLoading && forwardSearchError ? (
                <p className="direct-message-forward-status">{forwardSearchError}</p>
              ) : null}
              {!isForwardSearchLoading &&
                !forwardSearchError &&
                debouncedForwardSearchQuery &&
                forwardSearchResults.length === 0 ? (
                <p className="direct-message-forward-status">Nenhum usuario encontrado.</p>
              ) : null}
              {!isForwardSearchLoading && !forwardSearchError && !debouncedForwardSearchQuery ? (
                <p className="direct-message-forward-status">Digite para buscar uma conversa.</p>
              ) : null}
              {!isForwardSearchLoading && !forwardSearchError
                ? forwardSearchResults.map((profileResult) => (
                  <button
                    className="direct-message-forward-result-item"
                    disabled={isForwardingMessage}
                    key={profileResult.id}
                    onClick={() => {
                      void forwardMessageToProfile(profileResult);
                    }}
                    type="button"
                  >
                    <span className="direct-message-forward-result-avatar">
                      {profileResult.avatarUrl ? (
                        <img
                          alt={`Avatar de @${profileResult.username}`}
                          className="direct-message-forward-result-avatar-image"
                          src={profileResult.avatarUrl}
                        />
                      ) : (
                        getAvatarText(profileResult.username)
                      )}
                    </span>
                    <span className="direct-message-forward-result-name">
                      @{profileResult.username}
                    </span>
                  </button>
                ))
                : null}
            </div>
          </div>
        </div>
      ) : null}

      <form
        className={`direct-message-footer${isRecording ? " direct-message-footer--recording" : ""}`}
        onSubmit={handleSendMessage}
        ref={messageFormRef}
      >
        {!isRecording ? (
          <>
            <input
              className="direct-message-input"
              name="messageBody"
              lang="pt-BR"
              autoComplete="on"
              autoCorrect="on"
              disabled={!loggedUserId || !recipientProfileId}
              onChange={(event) => setMessageInput(event.target.value)}
              placeholder={editingMessageId ? "Editar mensagem..." : "Send Message..."}
              spellCheck={true}
              type="text"
              value={messageInput}
            />
            <button
              className="direct-message-send-button"
              disabled={!canSendMessage}
              type="submit"
            >
              <FiSend />
            </button>
            <button className="direct-message-emoji-button" type="button">
              <BsEmojiSmile />
            </button>
            <button
              className="direct-message-attachment-button"
              disabled={!loggedUserId || !recipientProfileId || isSendingMessage || Boolean(editingMessageId)}
              onClick={openAttachmentPicker}
              type="button"
            >
              <MdAttachFile />
            </button>
          </>
        ) : null}
        <input
          accept={ATTACHMENT_ACCEPT}
          className="direct-message-attachment-input-hidden"
          name="messageAttachment"
          onChange={handleAttachmentChange}
          ref={attachmentInputRef}
          type="file"
        />
        <button
          className={`direct-message-voice-button ${isRecording ? "recording direct-message-voice-button--full" : ""}`}
          type="button"
          onClick={toggleRecording}
          disabled={!loggedUserId || !recipientProfileId || Boolean(editingMessageId)}
        >
          {isRecording ? (
            <span className="recording-indicator">
              <span className="recording-indicator-left">
                <span className="recording-dot"></span>
                {formatRecordingTime(recordingTime)}
              </span>
              <FaStop className="recording-stop-icon" />
            </span>
          ) : (
            <MdOutlineKeyboardVoice />
          )}
        </button>
      </form>

      {editHistoryMenu.visible ? (
        <div
          className="direct-message-edit-history-menu"
          onClick={(event) => {
            event.stopPropagation();
          }}
          style={{
            left: editHistoryMenu.x,
            top: editHistoryMenu.y,
          }}
        >
          <div className="direct-message-edit-history-header">Historico de edicao</div>
          <div className="direct-message-edit-history-body">
            {editHistoryMenu.loading ? (
              <p className="direct-message-edit-history-status">Carregando...</p>
            ) : null}
            {!editHistoryMenu.loading && editHistoryMenu.error ? (
              <p className="direct-message-edit-history-status">{editHistoryMenu.error}</p>
            ) : null}
            {!editHistoryMenu.loading &&
              !editHistoryMenu.error &&
              editHistoryMenu.entries.length === 0 ? (
              <p className="direct-message-edit-history-status">Sem historico dessa mensagem.</p>
            ) : null}
            {!editHistoryMenu.loading &&
              !editHistoryMenu.error &&
              editHistoryMenu.entries.length > 0
              ? editHistoryMenu.entries.map((entry, index) => (
                (() => {
                  const beforeSnapshot = parseEditSnapshot(entry.previous_body);
                  const afterSnapshot = parseEditSnapshot(entry.new_body);

                  return (
                    <article className="direct-message-edit-history-entry" key={entry.id}>
                      <span className="direct-message-edit-history-entry-index">
                        Edicao {editHistoryMenu.entries.length - index}
                      </span>
                      <span className="direct-message-edit-history-entry-time">
                        {formatEditHistoryTime(entry.created_at)}
                      </span>
                      <span className="direct-message-edit-history-entry-before">
                        Antes: {(beforeSnapshot?.body || entry.previous_body || "(vazio)")}
                      </span>
                      {beforeSnapshot?.mediaUrl ? (
                        <img
                          alt="Midia antes da edicao"
                          className="direct-message-edit-history-media-preview"
                          src={beforeSnapshot.mediaUrl}
                        />
                      ) : null}
                      <span className="direct-message-edit-history-entry-after">
                        Depois: {(afterSnapshot?.body || entry.new_body || "(vazio)")}
                      </span>
                      {afterSnapshot?.mediaUrl ? (
                        <img
                          alt="Midia depois da edicao"
                          className="direct-message-edit-history-media-preview"
                          src={afterSnapshot.mediaUrl}
                        />
                      ) : null}
                    </article>
                  );
                })()
              ))
              : null}
          </div>
        </div>
      ) : null}

      <PinnedMessageContextMenu
        menu={pinnedMessageContextMenu}
        onRemovePinnedMessage={(messageId) => {
          void removePinnedMessageFromBanner(messageId);
        }}
      />

      <CurrentUserContextMenu
        canToggleFollowCurrentUser={canToggleFollowCurrentUser}
        isCurrentUserFollowLoading={isCurrentUserFollowLoading}
        isFollowingCurrentUser={isFollowingCurrentUser}
        menu={currentUserContextMenu}
        onToggleFollow={() => {
          void toggleCurrentUserFollow();
        }}
        onViewMedia={() => {
          setIsMediaViewerOpen(true);
        }}
      />

      <MessageContextMenu
        canDeleteContextMessage={canDeleteContextMessage}
        canEditContextMessage={canEditContextMessage}
        canFavoriteForAll={Boolean(contextMenu.messageId && isUuid(contextMenu.messageId))}
        favoriteScopeMenuPosition={favoriteScopeMenuPosition}
        favoriteScopeTriggerRef={favoriteScopeTriggerRef}
        isContextMessageFavorited={isContextMessageFavorited}
        isContextMessagePinned={isContextMessagePinned}
        isContextMessageSelectedForReply={isContextMessageSelectedForReply}
        isFavoriteScopeMenuOpen={isFavoriteScopeMenuOpen}
        menu={contextMenu}
        onCloseFavoriteScopeMenu={closeFavoriteScopeMenu}
        onCopy={(messageId) => {
          void copyMessageContent(messageId);
        }}
        onDelete={(messageId) => {
          void deleteMessage(messageId);
        }}
        onFavoriteForAll={(messageId) => {
          void favoriteMessageForAll(messageId);
        }}
        onForward={startForwardMessage}
        onKeepFavoriteScopeMenuOpen={keepFavoriteScopeMenuOpen}
        onOpenFavoriteScopeMenu={openFavoriteScopeMenu}
        onScheduleFavoriteScopeMenuClose={scheduleFavoriteScopeMenuClose}
        onStartEdit={startEditMessage}
        onToggleFavorite={(messageId) => {
          void toggleFavoriteMessage(messageId);
        }}
        onTogglePinned={(messageId) => {
          void togglePinnedMessage(messageId);
        }}
        onToggleReply={toggleReplyMessage}
      />

      <MediaViewer
        isOpen={isMediaViewerOpen}
        messages={messages}
        onClose={() => setIsMediaViewerOpen(false)}
      />

      <ChatContextMenu
        visible={chatContextMenu.visible}
        x={chatContextMenu.x}
        y={chatContextMenu.y}
        onClose={closeChatContextMenu}
        onToggleNotifications={handleToggleNotifications}
        onToggleDarkMode={handleToggleDarkMode}
        onOpenThemeSelector={openThemeSelector}
        onOpenFontSelector={openFontSelector}
        onOpenWallpaperSelector={openWallpaperSelector}
        onDownloadMessages={downloadMessages}
        onToggleSound={handleToggleSound}
        notificationsEnabled={chatSettings?.notifications_enabled ?? true}
        darkModeEnabled={isDarkMode}
        soundEnabled={chatSettings?.sound_enabled ?? true}
      />

      <ThemeSelectorModal
        isOpen={isThemeSelectorOpen}
        onClose={() => setIsThemeSelectorOpen(false)}
        currentThemeId={currentTheme?.id || "default-dark"}
        onSelectTheme={handleThemeSelect}
      />

      <FontSizeSelector
        isOpen={isFontSizeSelectorOpen}
        onClose={() => setIsFontSizeSelectorOpen(false)}
        currentFontSize={fontSize}
        onSelectFontSize={handleFontSizeSelect}
      />

      <WallpaperSelector
        isOpen={isWallpaperSelectorOpen}
        onClose={() => setIsWallpaperSelectorOpen(false)}
        currentWallpaperUrl={wallpaperUrl}
        onSelectWallpaper={handleWallpaperSelect}
      />

      {zoomedImageUrl ? (
        <div
          className="direct-message-image-zoom-overlay"
          onClick={closeZoomedImageViewer}
          onWheel={(event) => {
            event.preventDefault();
            handleZoomWithDelta(event.deltaY > 0 ? -0.2 : 0.2);
          }}
        >
          <div
            className="direct-message-image-zoom-controls"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="direct-message-image-zoom-button"
              onClick={() => handleZoomWithDelta(-0.2)}
              type="button"
            >
              -
            </button>
            <span className="direct-message-image-zoom-value">
              {Math.round(zoomScale * 100)}%
            </span>
            <button
              className="direct-message-image-zoom-button"
              onClick={() => handleZoomWithDelta(0.2)}
              type="button"
            >
              +
            </button>
            <button
              className="direct-message-image-zoom-button"
              onClick={closeZoomedImageViewer}
              type="button"
            >
              Fechar
            </button>
          </div>
          <img
            alt="Midia ampliada"
            className="direct-message-image-zoomed"
            draggable={false}
            onClick={(event) => event.stopPropagation()}
            onMouseDown={(event) => {
              event.stopPropagation();

              if (zoomScale <= 1) {
                return;
              }

              zoomedImageDragRef.current = {
                originX: event.clientX,
                originY: event.clientY,
                x: zoomTranslate.x,
                y: zoomTranslate.y,
              };
            }}
            onMouseMove={(event) => {
              const dragState = zoomedImageDragRef.current;

              if (!dragState || zoomScale <= 1) {
                return;
              }

              const deltaX = event.clientX - dragState.originX;
              const deltaY = event.clientY - dragState.originY;

              setZoomTranslate({
                x: dragState.x + deltaX,
                y: dragState.y + deltaY,
              });
            }}
            onMouseUp={() => {
              zoomedImageDragRef.current = null;
            }}
            onMouseLeave={() => {
              zoomedImageDragRef.current = null;
            }}
            src={zoomedImageUrl}
            style={{
              transform: `translate(${zoomTranslate.x}px, ${zoomTranslate.y}px) scale(${zoomScale})`,
            }}
          />
        </div>
      ) : null}
    </main>
  );
}
