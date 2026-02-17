import { useEffect, useState, useCallback } from "react";
import { getLoggedUser } from "../auth/loggedUser";
import { getSupabaseClient } from "../../../lib/supabase";

const LAST_READ_STORAGE_KEY = "module_chat_last_read_by_conversation";

function getLastReadByConversation() {
  try {
    const rawValue = sessionStorage.getItem(LAST_READ_STORAGE_KEY);

    if (!rawValue) {
      return {} as Record<string, string>;
    }

    const parsedValue: unknown = JSON.parse(rawValue);

    return parsedValue && typeof parsedValue === "object"
      ? (parsedValue as Record<string, string>)
      : ({} as Record<string, string>);
  } catch {
    return {} as Record<string, string>;
  }
}

function saveLastReadByConversation(nextValue: Record<string, string>) {
  try {
    sessionStorage.setItem(LAST_READ_STORAGE_KEY, JSON.stringify(nextValue));
  } catch {
    // Ignore storage failures.
  }
}

export function useUnreadMessages() {
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const loggedUserId = getLoggedUser()?.id;

  const calculateUnreadCount = useCallback(async () => {
    if (!loggedUserId) return;

    try {
      const supabase = getSupabaseClient();
      const lastReadByConversation = getLastReadByConversation();

      // Sem coluna is_read: calcula unread por timestamp da ultima leitura local.
      const { data: incomingMessages, error } = await supabase
        .from("direct_messages")
        .select("id, sender_profile_id, recipient_profile_id, created_at")
        .eq("recipient_profile_id", loggedUserId)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Supabase query error:", error);
        throw error;
      }

      const counts: Record<string, number> = {};

      incomingMessages?.forEach((message: any) => {
        const senderId = typeof message.sender_profile_id === "string" ? message.sender_profile_id : "";

        if (!senderId || senderId === loggedUserId) {
          return;
        }

        const createdAt = typeof message.created_at === "string" ? message.created_at : "";
        const lastReadAt = lastReadByConversation[senderId] ?? "";

        if (lastReadAt && createdAt && Date.parse(createdAt) <= Date.parse(lastReadAt)) {
          return;
        }

        counts[senderId] = (counts[senderId] || 0) + 1;
      });

      setUnreadCounts(counts);
    } catch (error) {
      console.error("Error calculating unread counts:", error);
      setUnreadCounts({});
    }
  }, [loggedUserId]);

  const markAsRead = useCallback(async (conversationUserId: string) => {
    if (!loggedUserId || !conversationUserId) return;

    try {
      const currentLastRead = getLastReadByConversation();
      currentLastRead[conversationUserId] = new Date().toISOString();
      saveLastReadByConversation(currentLastRead);

      setUnreadCounts((prev) => ({
        ...prev,
        [conversationUserId]: 0,
      }));
    } catch (error) {
      console.error("Error marking messages as read:", error);
    }
  }, [loggedUserId]);

  useEffect(() => {
    if (!loggedUserId) return;

    const supabase = getSupabaseClient();

    const channel = supabase
      .channel("unread_messages")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "direct_messages",
          filter: `recipient_profile_id=eq.${loggedUserId}`,
        },
        () => {
          calculateUnreadCount();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loggedUserId, calculateUnreadCount]);

  useEffect(() => {
    calculateUnreadCount();
  }, [calculateUnreadCount]);

  return {
    unreadCounts,
    markAsRead,
    calculateUnreadCount,
  };
}
