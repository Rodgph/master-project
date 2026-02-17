export type LoggedUserBannerType = "color" | "gif" | "image" | "video";

export type LoggedUser = {
  avatarUrl: string;
  bannerType: LoggedUserBannerType | null;
  bannerValue: string;
  bio: string;
  id: string;
  userName: string;
};

const LOGGED_USER_STORAGE_KEY = "module_chat_logged_user";
const MAX_PERSISTED_URL_LENGTH = 2048;

function getSessionStorage() {
  return window.sessionStorage;
}

function isValidHexColor(value: string) {
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
}

function canPersistUrl(value: string) {
  const normalizedValue = value.trim();
  return (
    normalizedValue.length > 0 &&
    normalizedValue.length <= MAX_PERSISTED_URL_LENGTH &&
    !normalizedValue.startsWith("data:")
  );
}

type LoggedUserBase = Omit<LoggedUser, "bannerType" | "bannerValue">;

function isLoggedUserBase(data: unknown): data is LoggedUserBase {
  if (!data || typeof data !== "object") {
    return false;
  }

  const parsedData = data as Partial<LoggedUserBase>;

  return (
    typeof parsedData.id === "string" &&
    typeof parsedData.userName === "string" &&
    typeof parsedData.bio === "string" &&
    typeof parsedData.avatarUrl === "string"
  );
}

function normalizeBannerType(value: unknown): LoggedUserBannerType | null {
  if (value === "color" || value === "gif" || value === "image" || value === "video") {
    return value;
  }

  return null;
}

function normalizeLoggedUser(data: LoggedUserBase & Partial<LoggedUser>) {
  return {
    avatarUrl: data.avatarUrl,
    bannerType: normalizeBannerType(data.bannerType),
    bannerValue: typeof data.bannerValue === "string" ? data.bannerValue : "",
    bio: data.bio,
    id: data.id,
    userName: data.userName,
  };
}

function sanitizeLoggedUserForStorage(user: LoggedUser): LoggedUser {
  const safeAvatarUrl = canPersistUrl(user.avatarUrl) ? user.avatarUrl.trim() : "";

  if (user.bannerType === "color") {
    const safeBannerColor = isValidHexColor(user.bannerValue)
      ? user.bannerValue.trim()
      : "";

    return {
      ...user,
      avatarUrl: safeAvatarUrl,
      bannerType: safeBannerColor ? "color" : null,
      bannerValue: safeBannerColor,
    };
  }

  const safeBannerUrl = canPersistUrl(user.bannerValue) ? user.bannerValue.trim() : "";

  return {
    ...user,
    avatarUrl: safeAvatarUrl,
    bannerType: safeBannerUrl ? user.bannerType : null,
    bannerValue: safeBannerUrl,
  };
}

function getMinimalLoggedUser(user: LoggedUser): LoggedUser {
  return {
    avatarUrl: "",
    bannerType: null,
    bannerValue: "",
    bio: user.bio,
    id: user.id,
    userName: user.userName,
  };
}

export function getLoggedUser() {
  const rawData = getSessionStorage().getItem(LOGGED_USER_STORAGE_KEY);

  if (!rawData) {
    return null;
  }

  try {
    const parsedData: unknown = JSON.parse(rawData);
    return isLoggedUserBase(parsedData)
      ? normalizeLoggedUser(parsedData as LoggedUserBase & Partial<LoggedUser>)
      : null;
  } catch {
    return null;
  }
}

export function setLoggedUser(user: LoggedUser) {
  const safeUser = sanitizeLoggedUserForStorage(user);

  try {
    getSessionStorage().setItem(LOGGED_USER_STORAGE_KEY, JSON.stringify(safeUser));
  } catch {
    try {
      getSessionStorage().removeItem(LOGGED_USER_STORAGE_KEY);
      getSessionStorage().setItem(
        LOGGED_USER_STORAGE_KEY,
        JSON.stringify(getMinimalLoggedUser(user)),
      );
    } catch {
      // Ignore storage errors to avoid breaking profile save flow.
    }
  }
}

export function clearLoggedUser() {
  getSessionStorage().removeItem(LOGGED_USER_STORAGE_KEY);
}
