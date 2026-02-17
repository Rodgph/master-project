import { getLoggedUser } from "./loggedUser";

const PAUSE_ANIMATED_MEDIA_STORAGE_KEY_BASE = "module_chat_pause_animated_media";
const PAUSE_ANIMATED_MEDIA_EVENT = "module_chat_pause_animated_media_change";

function parseStoredBoolean(value: string | null) {
  if (!value) {
    return false;
  }

  const normalizedValue = value.trim().toLowerCase();
  return normalizedValue === "1" || normalizedValue === "true";
}

function getCurrentUserScopeKey() {
  const loggedUserId = getLoggedUser()?.id?.trim() || "guest";
  return `${PAUSE_ANIMATED_MEDIA_STORAGE_KEY_BASE}:${loggedUserId}`;
}

export function getPauseAnimatedMediaEnabled() {
  const storageKey = getCurrentUserScopeKey();

  try {
    return parseStoredBoolean(window.localStorage.getItem(storageKey));
  } catch {
    return false;
  }
}

export function setPauseAnimatedMediaEnabled(value: boolean) {
  const storageKey = getCurrentUserScopeKey();

  try {
    window.localStorage.setItem(storageKey, value ? "1" : "0");
  } catch {
    // Ignore storage failures and keep runtime state in memory via event.
  }

  window.dispatchEvent(
    new CustomEvent<{ isEnabled: boolean; key: string }>(PAUSE_ANIMATED_MEDIA_EVENT, {
      detail: {
        isEnabled: value,
        key: storageKey,
      },
    }),
  );
}

export function subscribePauseAnimatedMediaEnabled(onChange: (isEnabled: boolean) => void) {
  function handleStorageChange(event: StorageEvent) {
    const currentScopeKey = getCurrentUserScopeKey();

    if (event.key !== currentScopeKey) {
      return;
    }

    onChange(parseStoredBoolean(event.newValue));
  }

  function handleRuntimeChange(event: Event) {
    const customEvent = event as CustomEvent<{ isEnabled: boolean; key: string }>;
    const currentScopeKey = getCurrentUserScopeKey();

    if (customEvent.detail?.key !== currentScopeKey) {
      return;
    }

    onChange(Boolean(customEvent.detail?.isEnabled));
  }

  window.addEventListener("storage", handleStorageChange);
  window.addEventListener(PAUSE_ANIMATED_MEDIA_EVENT, handleRuntimeChange as EventListener);

  return () => {
    window.removeEventListener("storage", handleStorageChange);
    window.removeEventListener(PAUSE_ANIMATED_MEDIA_EVENT, handleRuntimeChange as EventListener);
  };
}
