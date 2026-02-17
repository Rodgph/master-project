import { type LoggedUserBannerType } from "./loggedUser";

export type ChatVisualCache = {
  avatarUrl: string;
  bannerType: LoggedUserBannerType | null;
  bannerValue: string;
  userName: string;
};

const CHAT_VISUAL_CACHE_STORAGE_KEY = "module_chat_chat_visual_cache";
const MAX_DATA_URL_LENGTH = 120_000;
const MAX_URL_LENGTH = 2_048;
const inMemoryChatVisualCache = new Map<string, ChatVisualCache>();

function normalizeBannerType(value: unknown): LoggedUserBannerType | null {
  if (value === "color" || value === "gif" || value === "image" || value === "video") {
    return value;
  }

  return null;
}

function hasVisualMedia(value: ChatVisualCache) {
  return Boolean(value.avatarUrl || (value.bannerType && value.bannerValue));
}

function canPersistMedia(value: string) {
  const normalizedValue = value.trim();

  if (!normalizedValue) {
    return false;
  }

  if (normalizedValue.startsWith("data:")) {
    return normalizedValue.length <= MAX_DATA_URL_LENGTH;
  }

  return normalizedValue.length <= MAX_URL_LENGTH;
}

function getChatVisualCacheKey(loggedUserId: string | null | undefined, chatId: string) {
  return `${CHAT_VISUAL_CACHE_STORAGE_KEY}:${loggedUserId ?? "guest"}:${chatId}`;
}

function normalizeRuntimeEntry(value: unknown): ChatVisualCache | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const parsedValue = value as Partial<ChatVisualCache>;
  const avatarUrl = typeof parsedValue.avatarUrl === "string" ? parsedValue.avatarUrl.trim() : "";
  const bannerType = normalizeBannerType(parsedValue.bannerType);
  const bannerValueRaw =
    typeof parsedValue.bannerValue === "string" ? parsedValue.bannerValue : "";
  const bannerValue = bannerValueRaw.trim();
  const normalizedBannerType = bannerType && bannerValue ? bannerType : null;

  const userName = typeof parsedValue.userName === "string" ? parsedValue.userName : "";

  if (!userName) {
    return null;
  }

  const normalizedEntry = {
    avatarUrl,
    bannerType: normalizedBannerType,
    bannerValue: normalizedBannerType ? bannerValue : "",
    userName,
  };

  return hasVisualMedia(normalizedEntry) ? normalizedEntry : null;
}

function sanitizeEntryForStorage(entry: ChatVisualCache): ChatVisualCache {
  const safeAvatarUrl = canPersistMedia(entry.avatarUrl) ? entry.avatarUrl.trim() : "";

  if (entry.bannerType === "color") {
    return {
      ...entry,
      avatarUrl: safeAvatarUrl,
      bannerType: entry.bannerValue.trim() ? "color" : null,
      bannerValue: entry.bannerValue.trim(),
    };
  }

  const safeBannerUrl = canPersistMedia(entry.bannerValue) ? entry.bannerValue.trim() : "";

  return {
    ...entry,
    avatarUrl: safeAvatarUrl,
    bannerType: safeBannerUrl ? entry.bannerType : null,
    bannerValue: safeBannerUrl,
  };
}

export function readChatVisualCache(loggedUserId: string | null | undefined, chatId: string) {
  const cacheKey = getChatVisualCacheKey(loggedUserId, chatId);
  const runtimeEntry = inMemoryChatVisualCache.get(cacheKey);

  if (runtimeEntry) {
    return runtimeEntry;
  }

  const rawData = sessionStorage.getItem(cacheKey);

  if (!rawData) {
    return null;
  }

  try {
    const parsedEntry = normalizeRuntimeEntry(JSON.parse(rawData));

    if (parsedEntry) {
      inMemoryChatVisualCache.set(cacheKey, parsedEntry);
    }

    return parsedEntry;
  } catch {
    return null;
  }
}

export function writeChatVisualCache(
  loggedUserId: string | null | undefined,
  chatId: string,
  visual: ChatVisualCache,
) {
  const normalizedEntry = normalizeRuntimeEntry(visual);

  if (!normalizedEntry) {
    return;
  }

  const cacheKey = getChatVisualCacheKey(loggedUserId, chatId);
  inMemoryChatVisualCache.set(cacheKey, normalizedEntry);
  const storageEntry = sanitizeEntryForStorage(normalizedEntry);

  if (!hasVisualMedia(storageEntry)) {
    sessionStorage.removeItem(cacheKey);
    return;
  }

  try {
    sessionStorage.setItem(cacheKey, JSON.stringify(storageEntry));
    return;
  } catch {
    try {
      sessionStorage.removeItem(cacheKey);
    } catch {
      // Ignore storage errors to avoid breaking chat flow.
    }
  }
}

export function removeChatVisualCache(loggedUserId: string | null | undefined, chatId: string) {
  const cacheKey = getChatVisualCacheKey(loggedUserId, chatId);
  inMemoryChatVisualCache.delete(cacheKey);
  sessionStorage.removeItem(cacheKey);
}
