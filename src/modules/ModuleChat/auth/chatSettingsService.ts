import { getSupabaseClient } from "../../../lib/supabase";

export type ChatSettings = {
  id: string;
  conversation_key: string;
  profile_id: string;
  notifications_enabled: boolean;
  sound_enabled: boolean;
  dark_mode_enabled: boolean;
  theme_color: string | null;
  font_size: "small" | "medium" | "large";
  wallpaper_url: string | null;
  created_at: string;
  updated_at: string;
};

export type ThemeOption = {
  id: string;
  name: string;
  primary_color: string;
  secondary_color: string;
  background_color: string;
  text_color: string;
  accent_color: string;
};

export const DEFAULT_THEMES: ThemeOption[] = [
  {
    id: "default-dark",
    name: "Escuro Padrao",
    primary_color: "#00ff66",
    secondary_color: "#111111",
    background_color: "#0a0a0a",
    text_color: "#f5f5f5",
    accent_color: "#1d1d1d",
  },
  {
    id: "ocean-blue",
    name: "Oceano Azul",
    primary_color: "#00b4d8",
    secondary_color: "#03045e",
    background_color: "#023e8a",
    text_color: "#ffffff",
    accent_color: "#0077b6",
  },
  {
    id: "sunset-orange",
    name: "Por do Sol",
    primary_color: "#ff6b35",
    secondary_color: "#f77f00",
    background_color: "#d62828",
    text_color: "#ffffff",
    accent_color: "#fcbf49",
  },
  {
    id: "forest-green",
    name: "Floresta",
    primary_color: "#52b788",
    secondary_color: "#2d6a4f",
    background_color: "#1b5e20",
    text_color: "#ffffff",
    accent_color: "#40916c",
  },
  {
    id: "royal-purple",
    name: "Roxo Real",
    primary_color: "#7209b7",
    secondary_color: "#560bad",
    background_color: "#3c096c",
    text_color: "#ffffff",
    accent_color: "#8b5cf6",
  },
];

export const FONT_SIZES = {
  small: "12px",
  medium: "14px",
  large: "16px",
} as const;

export async function getChatSettings(
  conversationKey: string,
  profileId: string
): Promise<ChatSettings | null> {
  try {
    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from("chat_settings")
      .select("*")
      .eq("conversation_key", conversationKey)
      .eq("profile_id", profileId)
      .single();

    if (error) {
      if (error.code === "PGRST116") {
        // No settings found, return default
        return createDefaultChatSettings(conversationKey, profileId);
      }
      throw error;
    }

    return data;
  } catch (error) {
    console.error("Error loading chat settings:", error);
    return createDefaultChatSettings(conversationKey, profileId);
  }
}

export async function updateChatSettings(
  conversationKey: string,
  profileId: string,
  updates: Partial<Omit<ChatSettings, "id" | "conversation_key" | "profile_id" | "created_at" | "updated_at">>
): Promise<ChatSettings> {
  try {
    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from("chat_settings")
      .upsert({
        conversation_key: conversationKey,
        profile_id: profileId,
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    
    return data;
  } catch (error) {
    console.error("Error updating chat settings:", error);
    throw error;
  }
}

export async function toggleNotifications(
  conversationKey: string,
  profileId: string,
  enabled: boolean
): Promise<void> {
  await updateChatSettings(conversationKey, profileId, {
    notifications_enabled: enabled,
  });
}

export async function toggleSound(
  conversationKey: string,
  profileId: string,
  enabled: boolean
): Promise<void> {
  await updateChatSettings(conversationKey, profileId, {
    sound_enabled: enabled,
  });
}

export async function toggleDarkMode(
  conversationKey: string,
  profileId: string,
  enabled: boolean
): Promise<void> {
  await updateChatSettings(conversationKey, profileId, {
    dark_mode_enabled: enabled,
  });
}

export async function updateTheme(
  conversationKey: string,
  profileId: string,
  themeId: string
): Promise<void> {
  const theme = DEFAULT_THEMES.find(t => t.id === themeId);
  if (!theme) throw new Error("Theme not found");
  
  await updateChatSettings(conversationKey, profileId, {
    theme_color: theme.primary_color,
  });
}

export async function updateFontSize(
  conversationKey: string,
  profileId: string,
  fontSize: "small" | "medium" | "large"
): Promise<void> {
  await updateChatSettings(conversationKey, profileId, {
    font_size: fontSize,
  });
}

export async function updateWallpaper(
  conversationKey: string,
  profileId: string,
  wallpaperUrl: string | null
): Promise<void> {
  await updateChatSettings(conversationKey, profileId, {
    wallpaper_url: wallpaperUrl,
  });
}

function createDefaultChatSettings(
  conversationKey: string,
  profileId: string
): ChatSettings {
  const defaultTheme = DEFAULT_THEMES[0];
  
  return {
    id: crypto.randomUUID(),
    conversation_key: conversationKey,
    profile_id: profileId,
    notifications_enabled: true,
    sound_enabled: true,
    dark_mode_enabled: true,
    theme_color: defaultTheme.primary_color,
    font_size: "medium",
    wallpaper_url: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

// Browser Notification API
export async function requestNotificationPermission(): Promise<boolean> {
  if (!("Notification" in window)) {
    console.log("This browser does not support notifications");
    return false;
  }

  if (Notification.permission === "granted") {
    return true;
  }

  if (Notification.permission !== "denied") {
    const permission = await Notification.requestPermission();
    return permission === "granted";
  }

  return false;
}

export function showNotification(
  title: string,
  options: NotificationOptions = {}
): void {
  if (Notification.permission === "granted") {
    new Notification(title, {
      icon: "/favicon.ico",
      badge: "/favicon.ico",
      ...options,
    });
  }
}

// Message Export Functionality
export function exportConversationToJSON(
  messages: any[],
  conversationKey: string,
  userName: string
): void {
  const exportData = {
    conversation_key: conversationKey,
    participant: userName,
    exported_at: new Date().toISOString(),
    total_messages: messages.length,
    messages: messages.map(msg => ({
      id: msg.id,
      text: msg.text,
      side: msg.side,
      timestamp: msg.timestamp,
      media_url: msg.mediaUrl,
      media_type: msg.mediaType,
      created_at: new Date(msg.timestamp).toISOString(),
    })),
  };

  const blob = new Blob([JSON.stringify(exportData, null, 2)], {
    type: "application/json",
  });
  
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `chat_${conversationKey}_${new Date().toISOString().split('T')[0]}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportConversationToTXT(
  messages: any[],
  conversationKey: string,
  userName: string
): void {
  let content = `Conversa com @${userName}\n`;
  content += `Chave: ${conversationKey}\n`;
  content += `Exportado em: ${new Date().toLocaleString("pt-BR")}\n`;
  content += `Total de mensagens: ${messages.length}\n`;
  content += `${"=".repeat(50)}\n\n`;

  messages.forEach(msg => {
    const date = new Date(msg.timestamp).toLocaleString("pt-BR");
    const sender = msg.side === "right" ? "Voce" : userName;
    content += `[${date}] ${sender}:\n`;
    content += `${msg.text}\n`;
    if (msg.mediaUrl) {
      content += `[Midia: ${msg.mediaType}] ${msg.mediaUrl}\n`;
    }
    content += "\n";
  });

  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `chat_${conversationKey}_${new Date().toISOString().split('T')[0]}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

