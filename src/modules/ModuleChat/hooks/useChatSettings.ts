import { useEffect, useState } from "react";
import {
  getChatSettings,
  updateChatSettings,
  type ChatSettings,
} from "../auth/chatSettingsService";

export function useChatSettings(conversationKey: string, profileId: string) {
  const [settings, setSettings] = useState<ChatSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!conversationKey || !profileId) {
      setLoading(false);
      return;
    }

    const loadSettings = async () => {
      try {
        setLoading(true);
        setError(null);
        
        const chatSettings = await getChatSettings(conversationKey, profileId);
        setSettings(chatSettings);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load settings");
      } finally {
        setLoading(false);
      }
    };

    loadSettings();
  }, [conversationKey, profileId]);

  const updateSettings = async (updates: Partial<Omit<ChatSettings, "id" | "conversation_key" | "profile_id" | "created_at" | "updated_at">>) => {
    try {
      setError(null);
      
      const updatedSettings = await updateChatSettings(conversationKey, profileId, updates);
      setSettings(updatedSettings);
      
      return updatedSettings;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to update settings";
      setError(errorMessage);
      throw err;
    }
  };

  return {
    settings,
    loading,
    error,
    updateSettings,
  };
}
