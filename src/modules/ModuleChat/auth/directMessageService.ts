import { getSupabaseClient } from "../../../lib/supabase";

export type DirectMessageType = "audio" | "gif" | "image" | "text" | "video";
export type DirectMessageMediaType = Exclude<DirectMessageType, "text">;

export type DirectMessageRow = {
  body: string;
  conversation_key: string;
  created_at: string;
  id: string;
  media_url?: string | null;
  message_type?: DirectMessageType | null;
  reply_to_message_id?: string | null;
  reply_to_message_ids?: string[] | null;
  recipient_profile_id: string;
  sender_profile_id: string;
};

export type DirectMessageFavoriteRow = {
  created_at: string;
  message_id: string;
  profile_id: string;
};

export type DirectMessageEditHistoryRow = {
  created_at: string;
  editor_profile_id: string;
  id: string;
  message_id: string;
  new_body: string;
  previous_body: string;
};

export type FavoriteDirectMessageEntry = {
  favoriteCreatedAt: string;
  message: DirectMessageRow;
};

export type ConversationPinRow = {
  conversation_key: string;
  created_at: string;
  message_id: string | null;
  pinned_by_profile_id: string;
  updated_at: string;
};

type LoadConversationMessagesOptions = {
  limit?: number;
  profileAId: string;
  profileBId: string;
};

type LoadRecentMessagesForProfileOptions = {
  limit?: number;
  profileId: string;
};

type LoadFavoriteMessageIdsOptions = {
  messageIds?: string[];
  profileId: string;
};

type LoadEditedMessageIdsOptions = {
  messageIds: string[];
};

type LoadFavoriteMessagesForProfileOptions = {
  limit?: number;
  profileId: string;
};

type LoadMessageEditHistoryOptions = {
  limit?: number;
  messageId: string;
};

type SendConversationMessageOptions = {
  body: string;
  mediaUrl?: string | null;
  messageType?: DirectMessageType;
  recipientProfileId: string;
  replyToMessageId?: string | null;
  replyToMessageIds?: string[];
  senderProfileId: string;
};

type UploadDirectMessageMediaOptions = {
  file: File;
  recipientProfileId: string;
  senderProfileId: string;
};

type UploadedDirectMessageMedia = {
  mediaType: DirectMessageMediaType;
  mediaUrl: string;
  storagePath: string;
};

type DeleteConversationMessageOptions = {
  messageId: string;
  senderProfileId: string;
};

type UpdateConversationMessageOptions = {
  body: string;
  mediaUrl?: string | null;
  messageType?: DirectMessageType | null;
  messageId: string;
  senderProfileId: string;
};

type AddMessageFavoriteOptions = {
  messageId: string;
  profileId: string;
};

type AddMessageFavoriteForAllOptions = {
  messageId: string;
  requesterProfileId: string;
};

type RemoveMessageFavoriteOptions = {
  messageId: string;
  profileId: string;
};

type LoadConversationPinOptions = {
  profileAId: string;
  profileBId: string;
};

type LoadConversationPinsOptions = {
  profileAId: string;
  profileBId: string;
};

type SetConversationPinOptions = {
  messageId: string;
  pinnedByProfileId: string;
  profileAId: string;
  profileBId: string;
};

type AddConversationPinOptions = {
  messageId: string;
  pinnedByProfileId: string;
  profileAId: string;
  profileBId: string;
};

type RemoveConversationPinOptions = {
  messageId: string;
  profileAId: string;
  profileBId: string;
};

type ClearConversationPinOptions = {
  profileAId: string;
  profileBId: string;
};

type SubscribeToConversationMessagesOptions = {
  onDelete?: (messageId: string) => void;
  onMessage: (message: DirectMessageRow) => void;
  onStatus?: (status: string, errorMessage?: string | null) => void;
  profileAId: string;
  profileBId: string;
};

type SubscribeToIncomingMessagesOptions = {
  onDelete?: (messageId: string) => void;
  onMessage: (message: DirectMessageRow) => void;
  onStatus?: (status: string, errorMessage?: string | null) => void;
  recipientProfileId: string;
};

type SubscribeToConversationPinOptions = {
  onPinChange: (pin: ConversationPinRow | null) => void;
  onStatus?: (status: string, errorMessage?: string | null) => void;
  profileAId: string;
  profileBId: string;
};

type SubscribeToConversationPinsOptions = {
  onStatus?: (status: string, errorMessage?: string | null) => void;
  onUpdate: () => void;
  profileAId: string;
  profileBId: string;
};

type SubscribeToFavoriteMessagesOptions = {
  onStatus?: (status: string, errorMessage?: string | null) => void;
  onUpdate: () => void;
  profileId: string;
};

const DEFAULT_HISTORY_LIMIT = 200;
const DEFAULT_FAVORITES_LIMIT = 120;
const DEFAULT_EDIT_HISTORY_LIMIT = 20;
const MAX_MESSAGE_LENGTH = 600;
const MAX_MEDIA_FILE_SIZE_BYTES = 20 * 1024 * 1024;
const DIRECT_MESSAGE_MEDIA_BUCKET = "direct-message-media";
let supportsDirectMessageReplyIdField: boolean | null = null;
let supportsDirectMessageReplyIdsField: boolean | null = null;

type ReplyFieldSelection = {
  includeReplyIdField: boolean;
  includeReplyIdsField: boolean;
};

function normalizeProfileId(value: string) {
  return value.trim();
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim(),
  );
}

function normalizeReplyMessageIds(value: Array<string | null | undefined>) {
  const uniqueMessageIds = new Set<string>();

  value.forEach((messageIdCandidate) => {
    const normalizedMessageId =
      typeof messageIdCandidate === "string" ? messageIdCandidate.trim() : "";

    if (!normalizedMessageId || !isUuid(normalizedMessageId)) {
      return;
    }

    uniqueMessageIds.add(normalizedMessageId);
  });

  return [...uniqueMessageIds];
}

function parseReplyMessageIds(value: unknown) {
  if (value === undefined || value === null) {
    return [] as string[];
  }

  if (Array.isArray(value)) {
    const parsedValues = value
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter((item) => item.length > 0);

    return normalizeReplyMessageIds(parsedValues);
  }

  if (typeof value === "string") {
    const trimmedValue = value.trim();

    if (!trimmedValue) {
      return [] as string[];
    }

    if (trimmedValue === "{}") {
      return [] as string[];
    }

    if (trimmedValue.startsWith("[") && trimmedValue.endsWith("]")) {
      try {
        const parsedJsonValue = JSON.parse(trimmedValue);
        return parseReplyMessageIds(parsedJsonValue);
      } catch {
        return [] as string[];
      }
    }

    if (trimmedValue.startsWith("{") && trimmedValue.endsWith("}")) {
      const innerValue = trimmedValue.slice(1, -1).trim();

      if (!innerValue) {
        return [] as string[];
      }

      const parsedValues = innerValue
        .split(",")
        .map((item) => item.trim().replace(/^"+|"+$/g, ""))
        .filter((item) => item.length > 0);

      return normalizeReplyMessageIds(parsedValues);
    }

    return normalizeReplyMessageIds([trimmedValue]);
  }

  return [] as string[];
}

function isValidDirectMessageType(value: unknown): value is DirectMessageType {
  return (
    value === "text" ||
    value === "image" ||
    value === "gif" ||
    value === "video" ||
    value === "audio"
  );
}

function inferMediaTypeFromFile(file: File): DirectMessageMediaType | null {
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

function normalizeUploadMimeType(value: string) {
  return value.split(";")[0].trim().toLowerCase();
}

function normalizeFileName(value: string) {
  const sanitizedName = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^\.+/, "");

  return sanitizedName || "file";
}

function encodeEditSnapshot(payload: {
  body: string;
  mediaUrl: string | null;
  messageType: DirectMessageType | null;
}) {
  return JSON.stringify({
    body: payload.body,
    mediaUrl: payload.mediaUrl,
    messageType: payload.messageType,
    schema: "direct_message_edit_snapshot_v1",
  });
}

function getMediaFileExtension(file: File, mediaType: DirectMessageMediaType) {
  const normalizedName = normalizeFileName(file.name);
  const currentExtension = normalizedName.split(".").pop();

  if (currentExtension && currentExtension.length <= 8) {
    return currentExtension;
  }

  if (mediaType === "video") {
    return "mp4";
  }

  if (mediaType === "audio") {
    return "webm";
  }

  if (mediaType === "gif") {
    return "gif";
  }

  return "jpg";
}

function getMediaFallbackBody(messageType: DirectMessageMediaType) {
  if (messageType === "audio") {
    return "Audio";
  }

  if (messageType === "video") {
    return "Video";
  }

  if (messageType === "gif") {
    return "GIF";
  }

  return "Imagem";
}

function formatStorageErrorMessage(rawMessage: string) {
  const normalizedMessage = rawMessage.toLowerCase();

  if (
    normalizedMessage.includes("bucket") &&
    (normalizedMessage.includes("not found") || normalizedMessage.includes("does not exist"))
  ) {
    return "Bucket direct-message-media nao encontrado. Rode o SQL 005_create_direct_message_media_bucket.sql.";
  }

  if (
    normalizedMessage.includes("row-level security") ||
    normalizedMessage.includes("permission denied")
  ) {
    return "Sem permissao para upload de midia. Rode o SQL 005_create_direct_message_media_bucket.sql.";
  }

  return rawMessage || "Falha no upload da midia.";
}

export function getConversationKey(profileAId: string, profileBId: string) {
  const [leftId, rightId] = [normalizeProfileId(profileAId), normalizeProfileId(profileBId)]
    .filter(Boolean)
    .sort();

  return `${leftId}__${rightId}`;
}

function isValidDirectMessageRow(value: unknown): value is DirectMessageRow {
  if (!value || typeof value !== "object") {
    return false;
  }

  const parsedValue = value as Partial<DirectMessageRow>;

  return (
    typeof parsedValue.id === "string" &&
    typeof parsedValue.body === "string" &&
    typeof parsedValue.conversation_key === "string" &&
    typeof parsedValue.sender_profile_id === "string" &&
    typeof parsedValue.recipient_profile_id === "string" &&
    typeof parsedValue.created_at === "string" &&
    (parsedValue.message_type === undefined ||
      parsedValue.message_type === null ||
      isValidDirectMessageType(parsedValue.message_type)) &&
    (parsedValue.reply_to_message_id === undefined ||
      parsedValue.reply_to_message_id === null ||
      typeof parsedValue.reply_to_message_id === "string") &&
    (parsedValue.reply_to_message_ids === undefined ||
      parsedValue.reply_to_message_ids === null ||
      (Array.isArray(parsedValue.reply_to_message_ids) &&
        parsedValue.reply_to_message_ids.every((item) => typeof item === "string")) ||
      typeof parsedValue.reply_to_message_ids === "string") &&
    (parsedValue.media_url === undefined ||
      parsedValue.media_url === null ||
      typeof parsedValue.media_url === "string")
  );
}

function normalizeDirectMessageRow(value: unknown): DirectMessageRow | null {
  if (!isValidDirectMessageRow(value)) {
    return null;
  }

  const parsedValue = value as DirectMessageRow;
  const replyToMessageIds = parseReplyMessageIds(parsedValue.reply_to_message_ids);

  return {
    ...parsedValue,
    reply_to_message_id:
      typeof parsedValue.reply_to_message_id === "string"
        ? parsedValue.reply_to_message_id.trim() || null
        : null,
    reply_to_message_ids: replyToMessageIds,
  };
}

function isValidDirectMessageFavoriteRow(value: unknown): value is DirectMessageFavoriteRow {
  if (!value || typeof value !== "object") {
    return false;
  }

  const parsedValue = value as Partial<DirectMessageFavoriteRow>;

  return (
    typeof parsedValue.profile_id === "string" &&
    typeof parsedValue.message_id === "string" &&
    typeof parsedValue.created_at === "string"
  );
}

function normalizeDirectMessageFavoriteRow(value: unknown): DirectMessageFavoriteRow | null {
  if (!isValidDirectMessageFavoriteRow(value)) {
    return null;
  }

  const parsedValue = value as DirectMessageFavoriteRow;

  return {
    created_at: parsedValue.created_at,
    message_id: parsedValue.message_id.trim(),
    profile_id: parsedValue.profile_id.trim(),
  };
}

function isValidDirectMessageEditHistoryRow(value: unknown): value is DirectMessageEditHistoryRow {
  if (!value || typeof value !== "object") {
    return false;
  }

  const parsedValue = value as Partial<DirectMessageEditHistoryRow>;

  return (
    typeof parsedValue.id === "string" &&
    typeof parsedValue.message_id === "string" &&
    typeof parsedValue.editor_profile_id === "string" &&
    typeof parsedValue.previous_body === "string" &&
    typeof parsedValue.new_body === "string" &&
    typeof parsedValue.created_at === "string"
  );
}

function normalizeDirectMessageEditHistoryRow(value: unknown): DirectMessageEditHistoryRow | null {
  if (!isValidDirectMessageEditHistoryRow(value)) {
    return null;
  }

  const parsedValue = value as DirectMessageEditHistoryRow;

  return {
    created_at: parsedValue.created_at,
    editor_profile_id: parsedValue.editor_profile_id.trim(),
    id: parsedValue.id.trim(),
    message_id: parsedValue.message_id.trim(),
    new_body: parsedValue.new_body,
    previous_body: parsedValue.previous_body,
  };
}

function isValidConversationPinRow(value: unknown): value is ConversationPinRow {
  if (!value || typeof value !== "object") {
    return false;
  }

  const parsedValue = value as Partial<ConversationPinRow>;

  return (
    typeof parsedValue.conversation_key === "string" &&
    typeof parsedValue.created_at === "string" &&
    (parsedValue.message_id === null || typeof parsedValue.message_id === "string") &&
    typeof parsedValue.pinned_by_profile_id === "string" &&
    typeof parsedValue.updated_at === "string"
  );
}

function normalizeConversationPinRow(value: unknown): ConversationPinRow | null {
  if (!isValidConversationPinRow(value)) {
    return null;
  }

  const parsedValue = value as ConversationPinRow;

  return {
    conversation_key: parsedValue.conversation_key.trim(),
    created_at: parsedValue.created_at,
    message_id:
      typeof parsedValue.message_id === "string" ? parsedValue.message_id.trim() || null : null,
    pinned_by_profile_id: parsedValue.pinned_by_profile_id.trim(),
    updated_at: parsedValue.updated_at,
  };
}

function normalizeConversationPinRows(value: unknown[]) {
  const seenMessageIds = new Set<string>();

  return value
    .map((row) => normalizeConversationPinRow(row))
    .filter((row): row is ConversationPinRow => Boolean(row))
    .filter((row) => {
      const normalizedMessageId = typeof row.message_id === "string" ? row.message_id.trim() : "";

      if (!normalizedMessageId || seenMessageIds.has(normalizedMessageId)) {
        return false;
      }

      seenMessageIds.add(normalizedMessageId);
      return true;
    });
}

function formatDirectMessageFavoritesErrorMessage(rawMessage: string) {
  const normalizedMessage = rawMessage.toLowerCase();

  if (
    normalizedMessage.includes("direct_message_favorites") &&
    (normalizedMessage.includes("schema cache") ||
      normalizedMessage.includes("could not find") ||
      normalizedMessage.includes("relation") ||
      normalizedMessage.includes("404"))
  ) {
    return "Tabela direct_message_favorites nao encontrada. Rode o SQL 013_add_direct_message_favorites_and_pins.sql.";
  }

  return rawMessage || "Falha ao sincronizar favoritos.";
}

function isDirectMessageEditHistoryTableMissing(rawMessage: string) {
  const normalizedMessage = rawMessage.toLowerCase();

  return (
    normalizedMessage.includes("direct_message_edits") &&
    (normalizedMessage.includes("schema cache") ||
      normalizedMessage.includes("could not find") ||
      normalizedMessage.includes("relation") ||
      normalizedMessage.includes("404"))
  );
}

function formatDirectMessageEditHistoryErrorMessage(rawMessage: string) {
  if (isDirectMessageEditHistoryTableMissing(rawMessage)) {
    return "Tabela direct_message_edits nao encontrada. Rode o SQL 015_add_direct_message_edit_history.sql.";
  }

  return rawMessage || "Falha ao carregar historico de edicao.";
}

function formatConversationPinErrorMessage(rawMessage: string) {
  const normalizedMessage = rawMessage.toLowerCase();

  if (
    normalizedMessage.includes("direct_message_pins") &&
    (normalizedMessage.includes("schema cache") ||
      normalizedMessage.includes("could not find") ||
      normalizedMessage.includes("relation") ||
      normalizedMessage.includes("404"))
  ) {
    return "Tabela direct_message_pins nao encontrada. Rode o SQL 013_add_direct_message_favorites_and_pins.sql.";
  }

  if (
    normalizedMessage.includes("direct_message_pins") &&
    (normalizedMessage.includes("on conflict") ||
      normalizedMessage.includes("unique") ||
      normalizedMessage.includes("primary key"))
  ) {
    return "Schema de pins desatualizado. Rode o SQL 016_enable_multi_direct_message_pins.sql.";
  }

  return rawMessage || "Falha ao sincronizar mensagem fixada.";
}

function formatDirectMessagesErrorMessage(rawMessage: string) {
  const normalizedMessage = rawMessage.toLowerCase();

  if (
    normalizedMessage.includes("direct_messages") &&
    (normalizedMessage.includes("message_type") ||
      normalizedMessage.includes("media_url") ||
      normalizedMessage.includes("reply_to_message_id") ||
      normalizedMessage.includes("reply_to_message_ids") ||
      normalizedMessage.includes("column")) &&
    (normalizedMessage.includes("does not exist") || normalizedMessage.includes("404"))
  ) {
    return "Campos ausentes em direct_messages. Rode os SQLs 004_add_direct_message_media_fields.sql, 011_add_direct_message_reply_fields.sql e 012_add_direct_message_multi_reply_fields.sql.";
  }

  if (
    normalizedMessage.includes("direct_messages") &&
    (normalizedMessage.includes("schema cache") ||
      normalizedMessage.includes("could not find") ||
      normalizedMessage.includes("relation") ||
      normalizedMessage.includes("404"))
  ) {
    return "Tabela direct_messages nao encontrada no Supabase. Rode o SQL 003_create_direct_messages.sql.";
  }

  return rawMessage || "Falha em direct_messages.";
}

function shouldRetryWithoutReplyField(error: {
  code?: string;
  details?: string;
  hint?: string;
  message?: string;
} | null) {
  if (!error) {
    return false;
  }

  if (error.code === "42703" || error.code === "PGRST100" || error.code === "PGRST204") {
    return true;
  }

  const normalizedErrorText = [error.message, error.details, error.hint]
    .filter((value): value is string => typeof value === "string" && value.length > 0)
    .join(" ")
    .toLowerCase();

  const hasReplyFieldError =
    normalizedErrorText.includes("reply_to_message_id") ||
    normalizedErrorText.includes("reply_to_message_ids");

  if (
    hasReplyFieldError &&
    (normalizedErrorText.includes("does not exist") ||
      normalizedErrorText.includes("schema cache") ||
      normalizedErrorText.includes("column") ||
      normalizedErrorText.includes("could not find") ||
      normalizedErrorText.includes("bad request"))
  ) {
    return true;
  }

  return false;
}

function getDirectMessagesSelectColumns(options: ReplyFieldSelection) {
  const baseColumns =
    "id, body, conversation_key, sender_profile_id, recipient_profile_id, created_at, message_type, media_url";

  const replyColumns: string[] = [];

  if (options.includeReplyIdField) {
    replyColumns.push("reply_to_message_id");
  }

  if (options.includeReplyIdsField) {
    replyColumns.push("reply_to_message_ids");
  }

  return replyColumns.length > 0 ? `${baseColumns}, ${replyColumns.join(", ")}` : baseColumns;
}

function getReplyFieldAttempts() {
  const canUseReplyIdField = supportsDirectMessageReplyIdField !== false;
  const canUseReplyIdsField = supportsDirectMessageReplyIdsField !== false;
  const attempts = [
    {
      includeReplyIdField: canUseReplyIdField,
      includeReplyIdsField: canUseReplyIdsField,
    },
    {
      includeReplyIdField: canUseReplyIdField,
      includeReplyIdsField: false,
    },
    {
      includeReplyIdField: false,
      includeReplyIdsField: canUseReplyIdsField,
    },
    {
      includeReplyIdField: false,
      includeReplyIdsField: false,
    },
  ];

  return attempts.filter((attempt, index) => {
    return (
      attempts.findIndex(
        (candidate) =>
          candidate.includeReplyIdField === attempt.includeReplyIdField &&
          candidate.includeReplyIdsField === attempt.includeReplyIdsField,
      ) === index
    );
  });
}

function getSendReplyFieldAttempts(replyMessageCount: number) {
  if (replyMessageCount <= 0) {
    return [
      {
        includeReplyIdField: false,
        includeReplyIdsField: false,
      },
    ] as ReplyFieldSelection[];
  }

  if (replyMessageCount > 1) {
    if (supportsDirectMessageReplyIdsField === false) {
      return [] as ReplyFieldSelection[];
    }

    const attempts = [
      {
        includeReplyIdField: supportsDirectMessageReplyIdField !== false,
        includeReplyIdsField: true,
      },
      {
        includeReplyIdField: false,
        includeReplyIdsField: true,
      },
    ];

    return attempts.filter((attempt, index) => {
      return (
        attempts.findIndex(
          (candidate) =>
            candidate.includeReplyIdField === attempt.includeReplyIdField &&
            candidate.includeReplyIdsField === attempt.includeReplyIdsField,
        ) === index
      );
    });
  }

  return getReplyFieldAttempts();
}

function applyReplyFieldSupportAfterSuccess(
  successfulAttempt: ReplyFieldSelection,
  failedWithReplyIdField: boolean,
  failedWithReplyIdsField: boolean,
) {
  if (successfulAttempt.includeReplyIdField) {
    supportsDirectMessageReplyIdField = true;
  } else if (failedWithReplyIdField) {
    supportsDirectMessageReplyIdField = false;
  }

  if (successfulAttempt.includeReplyIdsField) {
    supportsDirectMessageReplyIdsField = true;
  } else if (failedWithReplyIdsField) {
    supportsDirectMessageReplyIdsField = false;
  }
}

function getDeletedMessageId(value: unknown) {
  if (!value || typeof value !== "object") {
    return null;
  }

  const parsedValue = value as { id?: unknown };

  if (typeof parsedValue.id !== "string") {
    return null;
  }

  const normalizedMessageId = parsedValue.id.trim();

  return normalizedMessageId || null;
}

function getFavoriteMessageId(value: unknown) {
  if (!value || typeof value !== "object") {
    return null;
  }

  const parsedValue = value as { message_id?: unknown };

  if (typeof parsedValue.message_id !== "string") {
    return null;
  }

  const normalizedMessageId = parsedValue.message_id.trim();

  return normalizedMessageId || null;
}

async function queryConversationMessages(options: {
  conversationKey: string;
  includeReplyField: ReplyFieldSelection;
  limit: number;
}) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("direct_messages")
    .select(getDirectMessagesSelectColumns(options.includeReplyField))
    .eq("conversation_key", options.conversationKey)
    .order("created_at", { ascending: true })
    .limit(options.limit)
    .returns<DirectMessageRow[]>();

  return { data, error };
}

async function queryRecentMessagesForProfile(options: {
  includeReplyField: ReplyFieldSelection;
  limit: number;
  profileId: string;
}) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("direct_messages")
    .select(getDirectMessagesSelectColumns(options.includeReplyField))
    .or(`sender_profile_id.eq.${options.profileId},recipient_profile_id.eq.${options.profileId}`)
    .order("created_at", { ascending: false })
    .limit(options.limit)
    .returns<DirectMessageRow[]>();

  return { data, error };
}

async function queryMessagesByIds(options: {
  includeReplyField: ReplyFieldSelection;
  messageIds: string[];
}) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("direct_messages")
    .select(getDirectMessagesSelectColumns(options.includeReplyField))
    .in("id", options.messageIds)
    .returns<DirectMessageRow[]>();

  return { data, error };
}

export async function loadConversationMessages(options: LoadConversationMessagesOptions) {
  const profileAId = normalizeProfileId(options.profileAId);
  const profileBId = normalizeProfileId(options.profileBId);
  const conversationKey = getConversationKey(profileAId, profileBId);

  if (!profileAId || !profileBId) {
    return [] as DirectMessageRow[];
  }

  const limit = options.limit ?? DEFAULT_HISTORY_LIMIT;
  const replyFieldAttempts = getReplyFieldAttempts();
  let failedWithReplyIdField = false;
  let failedWithReplyIdsField = false;

  for (const replyFieldAttempt of replyFieldAttempts) {
    const queryResult = await queryConversationMessages({
      conversationKey,
      includeReplyField: replyFieldAttempt,
      limit,
    });

    if (!queryResult.error) {
      applyReplyFieldSupportAfterSuccess(
        replyFieldAttempt,
        failedWithReplyIdField,
        failedWithReplyIdsField,
      );
      return (queryResult.data ?? [])
        .map((message) => normalizeDirectMessageRow(message))
        .filter((message): message is DirectMessageRow => Boolean(message));
    }

    if (!shouldRetryWithoutReplyField(queryResult.error)) {
      throw new Error(formatDirectMessagesErrorMessage(queryResult.error.message));
    }

    failedWithReplyIdField = failedWithReplyIdField || replyFieldAttempt.includeReplyIdField;
    failedWithReplyIdsField = failedWithReplyIdsField || replyFieldAttempt.includeReplyIdsField;
  }

  throw new Error("Falha ao carregar mensagens.");
}

export async function loadRecentMessagesForProfile(
  options: LoadRecentMessagesForProfileOptions,
) {
  const profileId = normalizeProfileId(options.profileId);

  if (!profileId) {
    return [] as DirectMessageRow[];
  }

  const limit = options.limit ?? DEFAULT_HISTORY_LIMIT;
  const replyFieldAttempts = getReplyFieldAttempts();
  let failedWithReplyIdField = false;
  let failedWithReplyIdsField = false;

  for (const replyFieldAttempt of replyFieldAttempts) {
    const queryResult = await queryRecentMessagesForProfile({
      includeReplyField: replyFieldAttempt,
      limit,
      profileId,
    });

    if (!queryResult.error) {
      applyReplyFieldSupportAfterSuccess(
        replyFieldAttempt,
        failedWithReplyIdField,
        failedWithReplyIdsField,
      );
      return (queryResult.data ?? [])
        .map((message) => normalizeDirectMessageRow(message))
        .filter((message): message is DirectMessageRow => Boolean(message));
    }

    if (!shouldRetryWithoutReplyField(queryResult.error)) {
      throw new Error(formatDirectMessagesErrorMessage(queryResult.error.message));
    }

    failedWithReplyIdField = failedWithReplyIdField || replyFieldAttempt.includeReplyIdField;
    failedWithReplyIdsField = failedWithReplyIdsField || replyFieldAttempt.includeReplyIdsField;
  }

  throw new Error("Falha ao carregar mensagens recentes.");
}

export async function sendConversationMessage(options: SendConversationMessageOptions) {
  const senderProfileId = normalizeProfileId(options.senderProfileId);
  const recipientProfileId = normalizeProfileId(options.recipientProfileId);
  const conversationKey = getConversationKey(senderProfileId, recipientProfileId);
  const normalizedMessageType: DirectMessageType = options.messageType ?? "text";
  const normalizedMediaUrl = options.mediaUrl?.trim() || null;
  const normalizedReplyToMessageIds = normalizeReplyMessageIds([
    ...(options.replyToMessageIds ?? []),
    options.replyToMessageId ?? null,
  ]);
  const normalizedReplyToMessageId = normalizedReplyToMessageIds[0] ?? null;
  let normalizedBody = options.body.trim().slice(0, MAX_MESSAGE_LENGTH);

  if (!senderProfileId || !recipientProfileId) {
    throw new Error("Mensagem invalida.");
  }

  if (normalizedMessageType !== "text" && !normalizedMediaUrl) {
    throw new Error("Mensagem de midia sem URL.");
  }

  if (!normalizedBody) {
    if (normalizedMessageType === "text") {
      throw new Error("Mensagem invalida.");
    }

    normalizedBody = getMediaFallbackBody(normalizedMessageType);
  }

  const supabase = getSupabaseClient();

  async function executeSend(replyFields: ReplyFieldSelection) {
    const insertPayload = {
      body: normalizedBody,
      conversation_key: conversationKey,
      media_url: normalizedMediaUrl,
      message_type: normalizedMessageType,
      recipient_profile_id: recipientProfileId,
      sender_profile_id: senderProfileId,
      ...(replyFields.includeReplyIdField
        ? { reply_to_message_id: normalizedReplyToMessageId }
        : {}),
      ...(replyFields.includeReplyIdsField
        ? { reply_to_message_ids: normalizedReplyToMessageIds }
        : {}),
    };

    const { data, error } = await supabase
      .from("direct_messages")
      .insert(insertPayload)
      .select(getDirectMessagesSelectColumns(replyFields))
      .single<DirectMessageRow>();

    return { data, error };
  }

  if (normalizedReplyToMessageIds.length === 0) {
    const sendAttempt = await executeSend({
      includeReplyIdField: false,
      includeReplyIdsField: false,
    });

    if (sendAttempt.error || !sendAttempt.data) {
      throw new Error(
        formatDirectMessagesErrorMessage(
          sendAttempt.error?.message ?? "Falha ao enviar mensagem.",
        ),
      );
    }

    const normalizedMessage = normalizeDirectMessageRow(sendAttempt.data);

    if (!normalizedMessage) {
      throw new Error("Mensagem enviada em formato invalido.");
    }

    return normalizedMessage;
  }

  const replyFieldAttempts = getSendReplyFieldAttempts(normalizedReplyToMessageIds.length);

  if (replyFieldAttempts.length === 0 && normalizedReplyToMessageIds.length > 1) {
    throw new Error(
      "Resposta multipla indisponivel no banco. Rode o SQL 012_add_direct_message_multi_reply_fields.sql.",
    );
  }

  let failedWithReplyIdField = false;
  let failedWithReplyIdsField = false;

  for (const replyFieldAttempt of replyFieldAttempts) {
    const sendAttempt = await executeSend(replyFieldAttempt);

    if (!sendAttempt.error && sendAttempt.data) {
      applyReplyFieldSupportAfterSuccess(
        replyFieldAttempt,
        failedWithReplyIdField,
        failedWithReplyIdsField,
      );
      const normalizedMessage = normalizeDirectMessageRow(sendAttempt.data);

      if (!normalizedMessage) {
        throw new Error("Mensagem enviada em formato invalido.");
      }

      return normalizedMessage;
    }

    if (!shouldRetryWithoutReplyField(sendAttempt.error)) {
      throw new Error(
        formatDirectMessagesErrorMessage(sendAttempt.error?.message ?? "Falha ao enviar mensagem."),
      );
    }

    failedWithReplyIdField = failedWithReplyIdField || replyFieldAttempt.includeReplyIdField;
    failedWithReplyIdsField = failedWithReplyIdsField || replyFieldAttempt.includeReplyIdsField;
  }

  if (normalizedReplyToMessageIds.length > 1) {
    if (failedWithReplyIdsField) {
      supportsDirectMessageReplyIdsField = false;
    }

    throw new Error(
      "Resposta multipla indisponivel no banco. Rode o SQL 012_add_direct_message_multi_reply_fields.sql.",
    );
  }

  throw new Error("Falha ao enviar mensagem com resposta.");
}

export async function uploadDirectMessageMedia(
  options: UploadDirectMessageMediaOptions,
): Promise<UploadedDirectMessageMedia> {
  const senderProfileId = normalizeProfileId(options.senderProfileId);
  const recipientProfileId = normalizeProfileId(options.recipientProfileId);
  const file = options.file;

  if (!senderProfileId || !recipientProfileId || !file) {
    throw new Error("Arquivo de midia invalido.");
  }

  if (file.size <= 0) {
    throw new Error("Arquivo vazio.");
  }

  if (file.size > MAX_MEDIA_FILE_SIZE_BYTES) {
    throw new Error("Arquivo muito grande. Limite de 20MB.");
  }

  const mediaType = inferMediaTypeFromFile(file);

  if (!mediaType) {
    throw new Error("Formato invalido. Use imagem, video, GIF ou audio.");
  }

  const conversationKey = getConversationKey(senderProfileId, recipientProfileId);
  const fileExtension = getMediaFileExtension(file, mediaType);
  const uniqueId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const filePath = `${conversationKey}/${Date.now()}-${uniqueId}.${fileExtension}`;

  const supabase = getSupabaseClient();
  const normalizedContentType = file.type ? normalizeUploadMimeType(file.type) : "";
  const { error } = await supabase.storage
    .from(DIRECT_MESSAGE_MEDIA_BUCKET)
    .upload(filePath, file, {
      cacheControl: "3600",
      contentType: normalizedContentType || undefined,
      upsert: false,
    });

  if (error) {
    throw new Error(formatStorageErrorMessage(error.message));
  }

  const { data } = supabase.storage.from(DIRECT_MESSAGE_MEDIA_BUCKET).getPublicUrl(filePath);
  const mediaUrl = data.publicUrl?.trim();

  if (!mediaUrl) {
    throw new Error("Nao foi possivel gerar URL publica da midia.");
  }

  return {
    mediaType,
    mediaUrl,
    storagePath: filePath,
  };
}

export async function deleteConversationMessage(options: DeleteConversationMessageOptions) {
  const messageId = options.messageId.trim();
  const senderProfileId = normalizeProfileId(options.senderProfileId);

  if (!messageId || !senderProfileId) {
    throw new Error("Dados inválidos para deletar mensagem.");
  }

  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("direct_messages")
    .delete()
    .eq("id", messageId)
    .eq("sender_profile_id", senderProfileId);

  if (error) {
    throw new Error(formatDirectMessagesErrorMessage(error.message));
  }
}

export async function updateConversationMessage(options: UpdateConversationMessageOptions) {
  const messageId = options.messageId.trim();
  const senderProfileId = normalizeProfileId(options.senderProfileId);
  const normalizedBody = options.body.trim().slice(0, MAX_MESSAGE_LENGTH);
  const normalizedMediaUrl =
    typeof options.mediaUrl === "string" ? options.mediaUrl.trim() : null;
  const normalizedMessageType =
    options.messageType && isValidDirectMessageType(options.messageType)
      ? options.messageType
      : null;

  if (!messageId || !senderProfileId) {
    throw new Error("Dados invalidos para editar mensagem.");
  }

  const shouldUpdateMedia = Boolean(normalizedMediaUrl && normalizedMessageType);
  const shouldUpdateBody = normalizedBody.length > 0;

  if (!shouldUpdateBody && !shouldUpdateMedia) {
    throw new Error("Nada para atualizar na mensagem.");
  }

  const supabase = getSupabaseClient();
  const { data: previousMessage, error: previousMessageError } = await supabase
    .from("direct_messages")
    .select("body, media_url, message_type")
    .eq("id", messageId)
    .eq("sender_profile_id", senderProfileId)
    .maybeSingle<{
      body: string;
      media_url?: string | null;
      message_type?: DirectMessageType | null;
    }>();

  if (previousMessageError) {
    throw new Error(formatDirectMessagesErrorMessage(previousMessageError.message));
  }

  if (!previousMessage) {
    throw new Error("Mensagem nao encontrada para edicao.");
  }

  const normalizedPreviousBody = previousMessage.body.trim().slice(0, MAX_MESSAGE_LENGTH);
  const nextBody = shouldUpdateBody ? normalizedBody : normalizedPreviousBody;
  const normalizedPreviousMediaUrl =
    typeof previousMessage.media_url === "string" ? previousMessage.media_url.trim() : "";
  const normalizedPreviousMessageType =
    previousMessage.message_type && isValidDirectMessageType(previousMessage.message_type)
      ? previousMessage.message_type
      : null;
  const mediaChanged =
    shouldUpdateMedia &&
    (normalizedPreviousMediaUrl !== normalizedMediaUrl ||
      normalizedPreviousMessageType !== normalizedMessageType);
  const bodyChanged = normalizedPreviousBody !== nextBody;
  const replyFieldAttempts = getReplyFieldAttempts();
  let failedWithReplyIdField = false;
  let failedWithReplyIdsField = false;

  for (const replyFieldAttempt of replyFieldAttempts) {
    const updatePayload: {
      body: string;
      media_url?: string | null;
      message_type?: DirectMessageType;
    } = {
      body: nextBody,
    };

    if (shouldUpdateMedia && normalizedMediaUrl && normalizedMessageType) {
      updatePayload.media_url = normalizedMediaUrl;
      updatePayload.message_type = normalizedMessageType;
    }

    const { data, error } = await supabase
      .from("direct_messages")
      .update(updatePayload)
      .eq("id", messageId)
      .eq("sender_profile_id", senderProfileId)
      .select(getDirectMessagesSelectColumns(replyFieldAttempt))
      .single<DirectMessageRow>();

    if (!error && data) {
      applyReplyFieldSupportAfterSuccess(
        replyFieldAttempt,
        failedWithReplyIdField,
        failedWithReplyIdsField,
      );
      const normalizedMessage = normalizeDirectMessageRow(data);

      if (!normalizedMessage) {
        throw new Error("Mensagem atualizada em formato invalido.");
      }

      if (bodyChanged || mediaChanged) {
        const nextBodyForHistory = mediaChanged
          ? encodeEditSnapshot({
            body: nextBody,
            mediaUrl: shouldUpdateMedia ? normalizedMediaUrl : normalizedPreviousMediaUrl || null,
            messageType: shouldUpdateMedia
              ? normalizedMessageType
              : normalizedPreviousMessageType,
          })
          : nextBody;
        const previousBodyForHistory = mediaChanged
          ? encodeEditSnapshot({
            body: normalizedPreviousBody,
            mediaUrl: normalizedPreviousMediaUrl || null,
            messageType: normalizedPreviousMessageType,
          })
          : normalizedPreviousBody;
        const { error: editHistoryError } = await supabase.from("direct_message_edits").insert({
          editor_profile_id: senderProfileId,
          message_id: messageId,
          new_body: nextBodyForHistory,
          previous_body: previousBodyForHistory,
        });

        if (
          editHistoryError &&
          !isDirectMessageEditHistoryTableMissing(editHistoryError.message)
        ) {
          throw new Error(formatDirectMessageEditHistoryErrorMessage(editHistoryError.message));
        }
      }

      return normalizedMessage;
    }

    if (!shouldRetryWithoutReplyField(error)) {
      throw new Error(formatDirectMessagesErrorMessage(error?.message ?? "Falha ao editar mensagem."));
    }

    failedWithReplyIdField = failedWithReplyIdField || replyFieldAttempt.includeReplyIdField;
    failedWithReplyIdsField = failedWithReplyIdsField || replyFieldAttempt.includeReplyIdsField;
  }

  throw new Error("Falha ao editar mensagem.");
}

export async function loadEditedMessageIds(options: LoadEditedMessageIdsOptions) {
  const normalizedMessageIds = Array.from(
    new Set(options.messageIds.map((messageId) => messageId.trim()).filter(Boolean)),
  );

  if (normalizedMessageIds.length === 0) {
    return [] as string[];
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("direct_message_edits")
    .select("message_id")
    .in("message_id", normalizedMessageIds)
    .returns<Array<{ message_id: string }>>();

  if (error) {
    throw new Error(formatDirectMessageEditHistoryErrorMessage(error.message));
  }

  return Array.from(
    new Set(
      (data ?? [])
        .map((entry) => (typeof entry.message_id === "string" ? entry.message_id.trim() : ""))
        .filter(Boolean),
    ),
  );
}

export async function loadMessageEditHistory(options: LoadMessageEditHistoryOptions) {
  const messageId = options.messageId.trim();

  if (!messageId) {
    return [] as DirectMessageEditHistoryRow[];
  }

  const limit = options.limit ?? DEFAULT_EDIT_HISTORY_LIMIT;
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("direct_message_edits")
    .select("id, message_id, editor_profile_id, previous_body, new_body, created_at")
    .eq("message_id", messageId)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<DirectMessageEditHistoryRow[]>();

  if (error) {
    throw new Error(formatDirectMessageEditHistoryErrorMessage(error.message));
  }

  return (data ?? [])
    .map((entry) => normalizeDirectMessageEditHistoryRow(entry))
    .filter((entry): entry is DirectMessageEditHistoryRow => Boolean(entry));
}

export async function addMessageFavorite(options: AddMessageFavoriteOptions) {
  const profileId = normalizeProfileId(options.profileId);
  const messageId = options.messageId.trim();

  if (!profileId || !messageId) {
    throw new Error("Dados invalidos para favoritar mensagem.");
  }

  const supabase = getSupabaseClient();
  const { error } = await supabase.from("direct_message_favorites").insert({
    message_id: messageId,
    profile_id: profileId,
  });

  if (error && error.code !== "23505") {
    throw new Error(formatDirectMessageFavoritesErrorMessage(error.message));
  }
}

export async function addMessageFavoriteForAll(options: AddMessageFavoriteForAllOptions) {
  const requesterProfileId = normalizeProfileId(options.requesterProfileId);
  const messageId = options.messageId.trim();

  if (!requesterProfileId || !messageId) {
    throw new Error("Dados invalidos para favoritar mensagem para todos.");
  }

  const supabase = getSupabaseClient();
  const { data: messageRow, error: messageError } = await supabase
    .from("direct_messages")
    .select("sender_profile_id, recipient_profile_id")
    .eq("id", messageId)
    .maybeSingle<Pick<DirectMessageRow, "sender_profile_id" | "recipient_profile_id">>();

  if (messageError) {
    throw new Error(formatDirectMessagesErrorMessage(messageError.message));
  }

  if (!messageRow) {
    throw new Error("Mensagem nao encontrada para favoritar.");
  }

  const participantIds = Array.from(
    new Set(
      [messageRow.sender_profile_id, messageRow.recipient_profile_id]
        .map((profileId) => normalizeProfileId(profileId))
        .filter(Boolean),
    ),
  );

  if (!participantIds.includes(requesterProfileId)) {
    throw new Error("Somente participantes da conversa podem favoritar para todos.");
  }

  const { error: favoriteError } = await supabase.from("direct_message_favorites").upsert(
    participantIds.map((profileId) => ({
      message_id: messageId,
      profile_id: profileId,
    })),
    {
      onConflict: "profile_id,message_id",
    },
  );

  if (favoriteError) {
    throw new Error(formatDirectMessageFavoritesErrorMessage(favoriteError.message));
  }
}

export async function removeMessageFavorite(options: RemoveMessageFavoriteOptions) {
  const profileId = normalizeProfileId(options.profileId);
  const messageId = options.messageId.trim();

  if (!profileId || !messageId) {
    throw new Error("Dados invalidos para remover favorito.");
  }

  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("direct_message_favorites")
    .delete()
    .eq("profile_id", profileId)
    .eq("message_id", messageId);

  if (error) {
    throw new Error(formatDirectMessageFavoritesErrorMessage(error.message));
  }
}

export async function loadFavoriteMessageIds(options: LoadFavoriteMessageIdsOptions) {
  const profileId = normalizeProfileId(options.profileId);

  if (!profileId) {
    return [] as string[];
  }

  const normalizedMessageIds = Array.from(
    new Set((options.messageIds ?? []).map((messageId) => messageId.trim()).filter(Boolean)),
  );

  if ((options.messageIds?.length ?? 0) > 0 && normalizedMessageIds.length === 0) {
    return [] as string[];
  }

  const supabase = getSupabaseClient();
  let query = supabase
    .from("direct_message_favorites")
    .select("message_id")
    .eq("profile_id", profileId);

  if (normalizedMessageIds.length > 0) {
    query = query.in("message_id", normalizedMessageIds);
  }

  const { data, error } = await query.returns<Array<{ message_id: string }>>();

  if (error) {
    throw new Error(formatDirectMessageFavoritesErrorMessage(error.message));
  }

  return Array.from(
    new Set(
      (data ?? [])
        .map((entry) => (typeof entry.message_id === "string" ? entry.message_id.trim() : ""))
        .filter(Boolean),
    ),
  );
}

export async function loadFavoriteMessagesForProfile(
  options: LoadFavoriteMessagesForProfileOptions,
) {
  const profileId = normalizeProfileId(options.profileId);

  if (!profileId) {
    return [] as FavoriteDirectMessageEntry[];
  }

  const limit = options.limit ?? DEFAULT_FAVORITES_LIMIT;
  const supabase = getSupabaseClient();
  const { data: favoriteRows, error: favoritesError } = await supabase
    .from("direct_message_favorites")
    .select("profile_id, message_id, created_at")
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<DirectMessageFavoriteRow[]>();

  if (favoritesError) {
    throw new Error(formatDirectMessageFavoritesErrorMessage(favoritesError.message));
  }

  const normalizedFavoriteRows = (favoriteRows ?? [])
    .map((row) => normalizeDirectMessageFavoriteRow(row))
    .filter((row): row is DirectMessageFavoriteRow => Boolean(row));

  if (normalizedFavoriteRows.length === 0) {
    return [] as FavoriteDirectMessageEntry[];
  }

  const uniqueMessageIds = Array.from(new Set(normalizedFavoriteRows.map((row) => row.message_id)));
  const replyFieldAttempts = getReplyFieldAttempts();
  let failedWithReplyIdField = false;
  let failedWithReplyIdsField = false;

  for (const replyFieldAttempt of replyFieldAttempts) {
    const messageQuery = await queryMessagesByIds({
      includeReplyField: replyFieldAttempt,
      messageIds: uniqueMessageIds,
    });

    if (!messageQuery.error) {
      applyReplyFieldSupportAfterSuccess(
        replyFieldAttempt,
        failedWithReplyIdField,
        failedWithReplyIdsField,
      );
      const normalizedMessages = (messageQuery.data ?? [])
        .map((message) => normalizeDirectMessageRow(message))
        .filter((message): message is DirectMessageRow => Boolean(message));
      const messageById = new Map(normalizedMessages.map((message) => [message.id, message]));

      return normalizedFavoriteRows
        .map((favoriteRow) => {
          const message = messageById.get(favoriteRow.message_id);

          if (!message) {
            return null;
          }

          return {
            favoriteCreatedAt: favoriteRow.created_at,
            message,
          } satisfies FavoriteDirectMessageEntry;
        })
        .filter((entry): entry is FavoriteDirectMessageEntry => Boolean(entry));
    }

    if (!shouldRetryWithoutReplyField(messageQuery.error)) {
      throw new Error(formatDirectMessagesErrorMessage(messageQuery.error.message));
    }

    failedWithReplyIdField = failedWithReplyIdField || replyFieldAttempt.includeReplyIdField;
    failedWithReplyIdsField = failedWithReplyIdsField || replyFieldAttempt.includeReplyIdsField;
  }

  throw new Error("Falha ao carregar mensagens favoritas.");
}

export async function loadConversationPins(options: LoadConversationPinsOptions) {
  const profileAId = normalizeProfileId(options.profileAId);
  const profileBId = normalizeProfileId(options.profileBId);

  if (!profileAId || !profileBId) {
    return [] as ConversationPinRow[];
  }

  const conversationKey = getConversationKey(profileAId, profileBId);
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("direct_message_pins")
    .select("conversation_key, created_at, message_id, pinned_by_profile_id, updated_at")
    .eq("conversation_key", conversationKey)
    .order("created_at", { ascending: false })
    .returns<ConversationPinRow[]>();

  if (error) {
    throw new Error(formatConversationPinErrorMessage(error.message));
  }

  return normalizeConversationPinRows(data ?? []);
}

export async function loadConversationPin(options: LoadConversationPinOptions) {
  const pins = await loadConversationPins(options);

  return pins[0] ?? null;
}

export async function addConversationPin(options: AddConversationPinOptions) {
  const profileAId = normalizeProfileId(options.profileAId);
  const profileBId = normalizeProfileId(options.profileBId);
  const pinnedByProfileId = normalizeProfileId(options.pinnedByProfileId);
  const messageId = options.messageId.trim();

  if (!profileAId || !profileBId || !pinnedByProfileId || !messageId) {
    throw new Error("Dados invalidos para fixar mensagem.");
  }

  const conversationKey = getConversationKey(profileAId, profileBId);
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("direct_message_pins")
    .upsert(
      {
        conversation_key: conversationKey,
        message_id: messageId,
        pinned_by_profile_id: pinnedByProfileId,
      },
      { onConflict: "conversation_key,message_id" },
    )
    .select("conversation_key, created_at, message_id, pinned_by_profile_id, updated_at")
    .single<ConversationPinRow>();

  if (error) {
    if (
      error.code === "42P10" ||
      error.message.toLowerCase().includes("no unique or exclusion constraint")
    ) {
      const fallbackResult = await supabase
        .from("direct_message_pins")
        .upsert(
          {
            conversation_key: conversationKey,
            message_id: messageId,
            pinned_by_profile_id: pinnedByProfileId,
          },
          { onConflict: "conversation_key" },
        )
        .select("conversation_key, created_at, message_id, pinned_by_profile_id, updated_at")
        .single<ConversationPinRow>();

      if (fallbackResult.error) {
        throw new Error(formatConversationPinErrorMessage(fallbackResult.error.message));
      }

      const fallbackPin = normalizeConversationPinRow(fallbackResult.data);

      if (!fallbackPin) {
        throw new Error("Falha ao fixar mensagem.");
      }

      return fallbackPin;
    }

    throw new Error(formatConversationPinErrorMessage(error.message));
  }

  const normalizedPin = normalizeConversationPinRow(data);

  if (!normalizedPin) {
    throw new Error("Falha ao fixar mensagem.");
  }

  return normalizedPin;
}

export async function setConversationPin(options: SetConversationPinOptions) {
  return addConversationPin(options);
}

export async function removeConversationPin(options: RemoveConversationPinOptions) {
  const profileAId = normalizeProfileId(options.profileAId);
  const profileBId = normalizeProfileId(options.profileBId);
  const messageId = options.messageId.trim();

  if (!profileAId || !profileBId || !messageId) {
    throw new Error("Dados invalidos para remover mensagem fixada.");
  }

  const conversationKey = getConversationKey(profileAId, profileBId);
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("direct_message_pins")
    .delete()
    .eq("conversation_key", conversationKey)
    .eq("message_id", messageId);

  if (error) {
    throw new Error(formatConversationPinErrorMessage(error.message));
  }
}

export async function clearConversationPin(options: ClearConversationPinOptions) {
  const profileAId = normalizeProfileId(options.profileAId);
  const profileBId = normalizeProfileId(options.profileBId);

  if (!profileAId || !profileBId) {
    throw new Error("Dados invalidos para remover mensagem fixada.");
  }

  const conversationKey = getConversationKey(profileAId, profileBId);
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("direct_message_pins")
    .delete()
    .eq("conversation_key", conversationKey);

  if (error) {
    throw new Error(formatConversationPinErrorMessage(error.message));
  }
}

export function subscribeToConversationMessages(options: SubscribeToConversationMessagesOptions) {
  const profileAId = normalizeProfileId(options.profileAId);
  const profileBId = normalizeProfileId(options.profileBId);
  const conversationKey = getConversationKey(profileAId, profileBId);

  if (!profileAId || !profileBId) {
    return () => undefined;
  }

  const supabase = getSupabaseClient();
  const channel = supabase
    .channel(`direct_messages:${conversationKey}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        filter: `conversation_key=eq.${conversationKey}`,
        schema: "public",
        table: "direct_messages",
      },
      (payload) => {
        const normalizedMessage = normalizeDirectMessageRow(payload.new);

        if (normalizedMessage) {
          options.onMessage(normalizedMessage);
        }
      },
    )
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        filter: `conversation_key=eq.${conversationKey}`,
        schema: "public",
        table: "direct_messages",
      },
      (payload) => {
        const normalizedMessage = normalizeDirectMessageRow(payload.new);

        if (normalizedMessage) {
          options.onMessage(normalizedMessage);
        }
      },
    )
    .on(
      "postgres_changes",
      {
        event: "DELETE",
        schema: "public",
        table: "direct_messages",
      },
      (payload) => {
        const deletedMessageId = getDeletedMessageId(payload.old);

        if (deletedMessageId) {
          options.onDelete?.(deletedMessageId);
        }
      },
    )
    .subscribe((status, error) => {
      options.onStatus?.(status, error?.message ?? null);
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}

export function subscribeToIncomingMessages(options: SubscribeToIncomingMessagesOptions) {
  const recipientProfileId = normalizeProfileId(options.recipientProfileId);

  if (!recipientProfileId) {
    return () => undefined;
  }

  const supabase = getSupabaseClient();
  const channel = supabase
    .channel(`direct_messages:incoming:${recipientProfileId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        filter: `recipient_profile_id=eq.${recipientProfileId}`,
        schema: "public",
        table: "direct_messages",
      },
      (payload) => {
        const normalizedMessage = normalizeDirectMessageRow(payload.new);

        if (normalizedMessage) {
          options.onMessage(normalizedMessage);
        }
      },
    )
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        filter: `recipient_profile_id=eq.${recipientProfileId}`,
        schema: "public",
        table: "direct_messages",
      },
      (payload) => {
        const normalizedMessage = normalizeDirectMessageRow(payload.new);

        if (normalizedMessage) {
          options.onMessage(normalizedMessage);
        }
      },
    )
    .on(
      "postgres_changes",
      {
        event: "DELETE",
        schema: "public",
        table: "direct_messages",
      },
      (payload) => {
        const deletedMessageId = getDeletedMessageId(payload.old);

        if (deletedMessageId) {
          options.onDelete?.(deletedMessageId);
        }
      },
    )
    .subscribe((status, error) => {
      options.onStatus?.(status, error?.message ?? null);
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}

export function subscribeToConversationPin(options: SubscribeToConversationPinOptions) {
  return subscribeToConversationPins({
    onStatus: options.onStatus,
    onUpdate: () => {
      void loadConversationPin({
        profileAId: options.profileAId,
        profileBId: options.profileBId,
      })
        .then((pin) => {
          options.onPinChange(pin);
        })
        .catch(() => {
          options.onPinChange(null);
        });
    },
    profileAId: options.profileAId,
    profileBId: options.profileBId,
  });
}

export function subscribeToConversationPins(options: SubscribeToConversationPinsOptions) {
  const profileAId = normalizeProfileId(options.profileAId);
  const profileBId = normalizeProfileId(options.profileBId);
  const conversationKey = getConversationKey(profileAId, profileBId);

  if (!profileAId || !profileBId) {
    return () => undefined;
  }

  const supabase = getSupabaseClient();
  const channel = supabase
    .channel(`direct_message_pins:multi:${conversationKey}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        filter: `conversation_key=eq.${conversationKey}`,
        schema: "public",
        table: "direct_message_pins",
      },
      () => {
        options.onUpdate();
      },
    )
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        filter: `conversation_key=eq.${conversationKey}`,
        schema: "public",
        table: "direct_message_pins",
      },
      () => {
        options.onUpdate();
      },
    )
    .on(
      "postgres_changes",
      {
        event: "DELETE",
        filter: `conversation_key=eq.${conversationKey}`,
        schema: "public",
        table: "direct_message_pins",
      },
      () => {
        options.onUpdate();
      },
    )
    .subscribe((status, error) => {
      options.onStatus?.(status, error?.message ?? null);
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}

export function subscribeToFavoriteMessages(options: SubscribeToFavoriteMessagesOptions) {
  const profileId = normalizeProfileId(options.profileId);

  if (!profileId) {
    return () => undefined;
  }

  const supabase = getSupabaseClient();
  const channel = supabase
    .channel(`direct_message_favorites:${profileId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        filter: `profile_id=eq.${profileId}`,
        schema: "public",
        table: "direct_message_favorites",
      },
      (payload) => {
        if (getFavoriteMessageId(payload.new)) {
          options.onUpdate();
        }
      },
    )
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        filter: `profile_id=eq.${profileId}`,
        schema: "public",
        table: "direct_message_favorites",
      },
      () => {
        options.onUpdate();
      },
    )
    .on(
      "postgres_changes",
      {
        event: "DELETE",
        filter: `profile_id=eq.${profileId}`,
        schema: "public",
        table: "direct_message_favorites",
      },
      (payload) => {
        if (getFavoriteMessageId(payload.old)) {
          options.onUpdate();
        }
      },
    )
    .subscribe((status, error) => {
      options.onStatus?.(status, error?.message ?? null);
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}
