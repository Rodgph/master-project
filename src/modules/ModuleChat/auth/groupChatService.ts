import { getSupabaseClient } from "../../../lib/supabase";

type GroupChatRow = {
  avatar_url: string | null;
  created_at: string;
  created_by_profile_id: string;
  id: string;
  name: string;
};

type GroupChatMemberRow = {
  created_at: string;
  group_chat_id: string;
  profile_id: string;
};

type CreateGroupChatOptions = {
  avatarUrl?: string;
  creatorProfileId: string;
  memberProfileIds: string[];
  name: string;
};

type SubscribeToGroupMembershipsOptions = {
  onGroup: (group: GroupChatPreview) => void;
  onStatus?: (status: string, errorMessage?: string | null) => void;
  profileId: string;
};

export type GroupChatPreview = {
  avatarUrl: string;
  createdAt: string;
  createdByProfileId: string;
  id: string;
  memberCount: number;
  name: string;
};

function normalizeProfileId(value: string) {
  return value.trim();
}

function formatGroupChatErrorMessage(rawMessage: string) {
  const normalizedMessage = rawMessage.toLowerCase();

  if (
    (normalizedMessage.includes("group_chats") ||
      normalizedMessage.includes("group_chat_members")) &&
    (normalizedMessage.includes("schema cache") ||
      normalizedMessage.includes("relation") ||
      normalizedMessage.includes("could not find") ||
      normalizedMessage.includes("404"))
  ) {
    return "Tabelas de grupo ausentes. Rode o SQL 010_create_group_chats.sql.";
  }

  return rawMessage || "Falha ao sincronizar grupos.";
}

function mapGroupRowToPreview(group: GroupChatRow, memberCount: number): GroupChatPreview {
  return {
    avatarUrl: group.avatar_url ?? "",
    createdAt: group.created_at,
    createdByProfileId: group.created_by_profile_id,
    id: group.id,
    memberCount,
    name: group.name,
  };
}

async function loadGroupChatsByIds(groupIds: string[]) {
  const normalizedGroupIds = Array.from(
    new Set(groupIds.map((groupId) => groupId.trim()).filter(Boolean)),
  );

  if (normalizedGroupIds.length === 0) {
    return [] as GroupChatPreview[];
  }

  const supabase = getSupabaseClient();
  const { data: groups, error: groupsError } = await supabase
    .from("group_chats")
    .select("id, name, avatar_url, created_by_profile_id, created_at")
    .in("id", normalizedGroupIds)
    .returns<GroupChatRow[]>();

  if (groupsError) {
    throw new Error(formatGroupChatErrorMessage(groupsError.message));
  }

  if (!groups || groups.length === 0) {
    return [] as GroupChatPreview[];
  }

  const { data: members, error: membersError } = await supabase
    .from("group_chat_members")
    .select("group_chat_id")
    .in("group_chat_id", normalizedGroupIds)
    .returns<Pick<GroupChatMemberRow, "group_chat_id">[]>();

  if (membersError) {
    throw new Error(formatGroupChatErrorMessage(membersError.message));
  }

  const memberCountByGroupId = (members ?? []).reduce<Record<string, number>>(
    (accumulator, member) => {
      accumulator[member.group_chat_id] = (accumulator[member.group_chat_id] ?? 0) + 1;
      return accumulator;
    },
    {},
  );

  return groups
    .map((group) => mapGroupRowToPreview(group, memberCountByGroupId[group.id] ?? 0))
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
}

export async function loadGroupChatsForProfile(profileId: string) {
  const normalizedProfileId = normalizeProfileId(profileId);

  if (!normalizedProfileId) {
    return [] as GroupChatPreview[];
  }

  const supabase = getSupabaseClient();
  const { data: memberships, error: membershipsError } = await supabase
    .from("group_chat_members")
    .select("group_chat_id")
    .eq("profile_id", normalizedProfileId)
    .returns<Pick<GroupChatMemberRow, "group_chat_id">[]>();

  if (membershipsError) {
    throw new Error(formatGroupChatErrorMessage(membershipsError.message));
  }

  const groupIds = (memberships ?? []).map((membership) => membership.group_chat_id);
  return loadGroupChatsByIds(groupIds);
}

export async function createGroupChat(options: CreateGroupChatOptions) {
  const creatorProfileId = normalizeProfileId(options.creatorProfileId);
  const normalizedName = options.name.trim();
  const normalizedAvatarUrl = options.avatarUrl?.trim() ?? "";
  const uniqueMemberIds = Array.from(
    new Set(
      [creatorProfileId, ...options.memberProfileIds]
        .map((profileId) => normalizeProfileId(profileId))
        .filter(Boolean),
    ),
  );

  if (!creatorProfileId || !normalizedName || uniqueMemberIds.length < 2) {
    throw new Error("Dados invalidos para criar grupo.");
  }

  const supabase = getSupabaseClient();
  const { data: createdGroup, error: createGroupError } = await supabase
    .from("group_chats")
    .insert({
      avatar_url: normalizedAvatarUrl,
      created_by_profile_id: creatorProfileId,
      name: normalizedName,
    })
    .select("id, name, avatar_url, created_by_profile_id, created_at")
    .single<GroupChatRow>();

  if (createGroupError || !createdGroup) {
    throw new Error(formatGroupChatErrorMessage(createGroupError?.message ?? "Falha ao criar grupo."));
  }

  const membershipRows = uniqueMemberIds.map((memberProfileId) => ({
    group_chat_id: createdGroup.id,
    profile_id: memberProfileId,
  }));

  const { error: membersInsertError } = await supabase
    .from("group_chat_members")
    .insert(membershipRows);

  if (membersInsertError) {
    throw new Error(formatGroupChatErrorMessage(membersInsertError.message));
  }

  return mapGroupRowToPreview(createdGroup, uniqueMemberIds.length);
}

export function subscribeToGroupMemberships(options: SubscribeToGroupMembershipsOptions) {
  const profileId = normalizeProfileId(options.profileId);

  if (!profileId) {
    return () => undefined;
  }

  const supabase = getSupabaseClient();
  const channel = supabase
    .channel(`group_chat_members:profile:${profileId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        filter: `profile_id=eq.${profileId}`,
        schema: "public",
        table: "group_chat_members",
      },
      async (payload) => {
        const nextRow = payload.new as Partial<GroupChatMemberRow> | null;
        const groupChatId =
          nextRow && typeof nextRow.group_chat_id === "string" ? nextRow.group_chat_id : "";

        if (!groupChatId) {
          return;
        }

        try {
          const [group] = await loadGroupChatsByIds([groupChatId]);

          if (group) {
            options.onGroup(group);
          }
        } catch {
          // Ignore fetch failures for realtime group updates.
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
