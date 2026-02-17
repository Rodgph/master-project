import { getSupabaseClient } from "../../../lib/supabase";
import { type LoggedUser, type LoggedUserBannerType } from "./loggedUser";

type ProfileRow = {
  avatar_url: string | null;
  banner_type?: string | null;
  banner_value?: string | null;
  bio: string | null;
  id: string;
  is_private: boolean | null;
  allow_messages: boolean | null;
  online_status: string | null;
  username: string;
};

type EditableProfileFields = {
  avatarUrl: string;
  bannerType: LoggedUserBannerType | null;
  bannerValue: string;
  bio: string;
  userName: string;
  isPrivate?: boolean;
  allowMessages?: boolean;
  onlineStatus?: string;
};

type SearchProfileRow = {
  avatar_url: string | null;
  banner_type?: string | null;
  banner_value?: string | null;
  id: string;
  online_status?: string | null;
  username: string;
};

type ProfileVisualRow = {
  avatar_url: string | null;
  banner_type?: string | null;
  banner_value?: string | null;
  id: string;
  online_status?: string | null;
  username: string;
};

type ProfileFollowRow = {
  follower_profile_id: string;
  following_profile_id: string;
};

type ProfileStoryRow = {
  avatar_url: string | null;
  banner_type?: string | null;
  banner_value?: string | null;
  id: string;
  username: string;
};

type SubscribeToProfileVisualOptions = {
  onProfile: (profile: ProfileVisualResult) => void;
  onStatus?: (status: string, errorMessage?: string | null) => void;
  profileId: string;
};

export type SearchProfileResult = {
  avatarUrl: string;
  bannerType: LoggedUserBannerType | null;
  bannerValue: string;
  id: string;
  onlineStatus: ProfileOnlineStatus;
  username: string;
};

export type ProfileViewResult = {
  avatarUrl: string;
  bannerType: LoggedUserBannerType | null;
  bannerValue: string;
  bio: string;
  id: string;
  userName: string;
};

export type ProfileVisualResult = {
  avatarUrl: string;
  bannerType: LoggedUserBannerType | null;
  bannerValue: string;
  id: string;
  onlineStatus: ProfileOnlineStatus;
  userName: string;
};

export type FollowedStoryProfileResult = {
  avatarUrl: string;
  id: string;
  userName: string;
};

export type ProfileOnlineStatus = "away" | "busy" | "offline" | "online";

const PROFILE_MEDIA_BUCKET = "profile-media";
const MAX_PROFILE_MEDIA_SIZE_BYTES = 25 * 1024 * 1024;

function normalizeUserName(value: string) {
  return value.trim().replace(/\s+/g, "_");
}

function normalizeProfileId(value: string) {
  return value.trim();
}

function isDataUrl(value: string) {
  return value.trim().toLowerCase().startsWith("data:");
}

function getContentTypeFromDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:([^;,]+)(;base64)?,/i);
  return match?.[1]?.toLowerCase() ?? "";
}

function mapContentTypeToExtension(contentType: string, fallbackType: LoggedUserBannerType | null) {
  if (contentType === "image/jpeg") {
    return "jpg";
  }

  if (contentType === "image/png") {
    return "png";
  }

  if (contentType === "image/gif") {
    return "gif";
  }

  if (contentType === "video/mp4") {
    return "mp4";
  }

  if (contentType === "video/webm") {
    return "webm";
  }

  if (contentType === "video/quicktime") {
    return "mov";
  }

  if (fallbackType === "video") {
    return "mp4";
  }

  if (fallbackType === "gif") {
    return "gif";
  }

  return "jpg";
}

function formatProfileMediaErrorMessage(rawMessage: string) {
  const normalizedMessage = rawMessage.toLowerCase();

  if (
    normalizedMessage.includes("bucket") &&
    (normalizedMessage.includes("not found") || normalizedMessage.includes("does not exist"))
  ) {
    return "Bucket profile-media nao encontrado. Rode o SQL 006_create_profile_media_bucket.sql.";
  }

  if (
    normalizedMessage.includes("row-level security") ||
    normalizedMessage.includes("permission denied")
  ) {
    return "Sem permissao para upload de profile media. Rode o SQL 006_create_profile_media_bucket.sql.";
  }

  return rawMessage || "Falha ao subir midia de perfil.";
}

function formatProfileFollowErrorMessage(rawMessage: string) {
  const normalizedMessage = rawMessage.toLowerCase();

  if (
    normalizedMessage.includes("profile_follows") &&
    (normalizedMessage.includes("schema cache") ||
      normalizedMessage.includes("could not find") ||
      normalizedMessage.includes("relation") ||
      normalizedMessage.includes("404"))
  ) {
    return "Tabela profile_follows nao encontrada. Rode o SQL 008_create_profile_follows.sql.";
  }

  return rawMessage || "Falha ao atualizar follow.";
}

async function uploadProfileMediaDataUrl(options: {
  dataUrl: string;
  fallbackType: LoggedUserBannerType | null;
  kind: "avatar" | "banner";
  profileId: string;
}) {
  const supabase = getSupabaseClient();
  const normalizedDataUrl = options.dataUrl.trim();
  const response = await fetch(normalizedDataUrl);
  const blob = await response.blob();

  if (blob.size <= 0) {
    throw new Error("Arquivo vazio para upload.");
  }

  if (blob.size > MAX_PROFILE_MEDIA_SIZE_BYTES) {
    throw new Error("Arquivo muito grande. Limite de 25MB para avatar/banner.");
  }

  const contentType = blob.type || getContentTypeFromDataUrl(normalizedDataUrl);
  const fileExtension = mapContentTypeToExtension(contentType, options.fallbackType);
  const uniqueId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const filePath = `${options.profileId}/${options.kind}/${Date.now()}-${uniqueId}.${fileExtension}`;

  const { error } = await supabase.storage.from(PROFILE_MEDIA_BUCKET).upload(filePath, blob, {
    cacheControl: "3600",
    contentType: contentType || undefined,
    upsert: false,
  });

  if (error) {
    throw new Error(formatProfileMediaErrorMessage(error.message));
  }

  const { data } = supabase.storage.from(PROFILE_MEDIA_BUCKET).getPublicUrl(filePath);
  const publicUrl = data.publicUrl?.trim();

  if (!publicUrl) {
    throw new Error("Nao foi possivel gerar URL publica da imagem.");
  }

  return publicUrl;
}

function normalizeBannerType(value: unknown): LoggedUserBannerType | null {
  if (value === "color" || value === "gif" || value === "image" || value === "video") {
    return value;
  }

  return null;
}

function normalizeOnlineStatus(value: unknown): ProfileOnlineStatus {
  if (value === "away" || value === "busy" || value === "offline" || value === "online") {
    return value;
  }

  return "online";
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim(),
  );
}

function isProfileVisualRow(value: unknown): value is ProfileVisualRow {
  if (!value || typeof value !== "object") {
    return false;
  }

  const profile = value as Partial<ProfileVisualRow>;

  return (
    typeof profile.id === "string" &&
    typeof profile.username === "string" &&
    (profile.avatar_url === undefined ||
      profile.avatar_url === null ||
      typeof profile.avatar_url === "string") &&
    (profile.banner_type === undefined ||
      profile.banner_type === null ||
      typeof profile.banner_type === "string") &&
    (profile.banner_value === undefined ||
      profile.banner_value === null ||
      typeof profile.banner_value === "string") &&
    (profile.online_status === undefined ||
      profile.online_status === null ||
      typeof profile.online_status === "string")
  );
}

function mapProfileToLoggedUser(profile: ProfileRow): LoggedUser {
  return {
    avatarUrl: profile.avatar_url ?? "",
    bannerType: normalizeBannerType(profile.banner_type),
    bannerValue: profile.banner_value ?? "",
    bio: profile.bio ?? "",
    id: profile.id,
    userName: profile.username,
  };
}

function mapProfileToViewResult(profile: ProfileRow): ProfileViewResult {
  return {
    avatarUrl: profile.avatar_url ?? "",
    bannerType: normalizeBannerType(profile.banner_type),
    bannerValue: profile.banner_value ?? "",
    bio: profile.bio ?? "",
    id: profile.id,
    userName: profile.username,
  };
}

function mapProfileVisualRowToResult(profile: ProfileVisualRow): ProfileVisualResult {
  return {
    avatarUrl: profile.avatar_url ?? "",
    bannerType: normalizeBannerType(profile.banner_type),
    bannerValue: profile.banner_value ?? "",
    id: profile.id,
    onlineStatus: normalizeOnlineStatus(profile.online_status),
    userName: profile.username,
  };
}

function mapSearchProfileRowToResult(profile: SearchProfileRow): SearchProfileResult {
  return {
    avatarUrl: profile.avatar_url ?? "",
    bannerType: normalizeBannerType(profile.banner_type),
    bannerValue: profile.banner_value ?? "",
    id: profile.id,
    onlineStatus: normalizeOnlineStatus(profile.online_status),
    username: profile.username,
  };
}

async function loadSearchProfilesByIds(profileIds: string[]) {
  const uniqueProfileIds = Array.from(
    new Set(profileIds.map((profileId) => normalizeProfileId(profileId)).filter(Boolean)),
  );

  if (uniqueProfileIds.length === 0) {
    return [] as SearchProfileResult[];
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, avatar_url, banner_type, banner_value, online_status")
    .in("id", uniqueProfileIds)
    .order("username", { ascending: true })
    .returns<SearchProfileRow[]>();

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map(mapSearchProfileRowToResult);
}

export async function getLoggedUserProfileById(loggedUserId: string) {
  const supabase = getSupabaseClient();

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", loggedUserId)
    .maybeSingle<ProfileRow>();

  if (error) {
    throw new Error(error.message);
  }

  return profile ? mapProfileToLoggedUser(profile) : null;
}

export async function loginWithBasicUserName(rawUserName: string) {
  const userName = normalizeUserName(rawUserName);

  if (!userName) {
    throw new Error("Informe o nome de usuario para entrar.");
  }

  const supabase = getSupabaseClient();
  const selectColumns = "*";

  const { data: existingProfile, error: fetchError } = await supabase
    .from("profiles")
    .select(selectColumns)
    .eq("username", userName)
    .maybeSingle<ProfileRow>();

  if (fetchError) {
    throw new Error(fetchError.message);
  }

  if (existingProfile) {
    return mapProfileToLoggedUser(existingProfile);
  }

  const { data: newProfile, error: createError } = await supabase
    .from("profiles")
    .insert({
      avatar_url: "",
      bio: "",
      username: userName,
    })
    .select(selectColumns)
    .single<ProfileRow>();

  if (createError || !newProfile) {
    throw new Error(createError?.message ?? "Nao foi possivel criar o perfil.");
  }

  return mapProfileToLoggedUser(newProfile);
}

export async function updateLoggedUserProfile(
  loggedUserId: string,
  fields: EditableProfileFields,
) {
  const userName = normalizeUserName(fields.userName);

  if (!userName) {
    throw new Error("Nome de usuario invalido.");
  }

  const normalizedBannerType = fields.bannerType;
  let avatarUrl = fields.avatarUrl.trim();
  let bannerValue = fields.bannerValue.trim();

  if (isDataUrl(avatarUrl)) {
    avatarUrl = await uploadProfileMediaDataUrl({
      dataUrl: avatarUrl,
      fallbackType: "image",
      kind: "avatar",
      profileId: loggedUserId,
    });
  }

  if (normalizedBannerType && normalizedBannerType !== "color") {
    if (isDataUrl(bannerValue)) {
      bannerValue = await uploadProfileMediaDataUrl({
        dataUrl: bannerValue,
        fallbackType: normalizedBannerType,
        kind: "banner",
        profileId: loggedUserId,
      });
    }
  } else if (!normalizedBannerType) {
    bannerValue = "";
  }

  const supabase = getSupabaseClient();
  const selectColumns = "*";

  const { data: updatedProfile, error: updateError } = await supabase
    .from("profiles")
    .update({
      avatar_url: avatarUrl,
      banner_type: normalizedBannerType,
      banner_value: bannerValue,
      bio: fields.bio.trim(),
      username: userName,
    })
    .eq("id", loggedUserId)
    .select(selectColumns)
    .single<ProfileRow>();

  if (updateError || !updatedProfile) {
    const updateErrorMessage = updateError?.message ?? "";

    if (
      updateErrorMessage.includes("banner_type") ||
      updateErrorMessage.includes("banner_value")
    ) {
      throw new Error(
        "Campos de banner nao existem no banco. Rode o SQL de migracao para banner no Supabase.",
      );
    }

    throw new Error(updateErrorMessage || "Nao foi possivel atualizar o perfil.");
  }

  return mapProfileToLoggedUser(updatedProfile);
}

export async function updatePrivacySettings(
  loggedUserId: string,
  settings: {
    isPrivate?: boolean;
    allowMessages?: boolean;
    onlineStatus?: string;
  },
) {
  const supabase = getSupabaseClient();
  
  const { data: updatedProfile, error: updateError } = await supabase
    .from("profiles")
    .update({
      is_private: settings.isPrivate,
      allow_messages: settings.allowMessages,
      online_status: settings.onlineStatus,
    })
    .eq("id", loggedUserId)
    .select("*")
    .single<ProfileRow>();

  if (updateError) {
    if (updateError.message.includes("is_private") || 
        updateError.message.includes("allow_messages") || 
        updateError.message.includes("online_status")) {
      throw new Error("Campos de privacidade nao existem no banco. Rode o SQL de migracao para privacidade no Supabase.");
    }
    throw new Error(updateError.message || "Nao foi possivel atualizar as configuracoes de privacidade.");
  }

  return {
    isPrivate: updatedProfile.is_private ?? false,
    allowMessages: updatedProfile.allow_messages ?? true,
    onlineStatus: updatedProfile.online_status ?? "online",
  };
}

export async function getPrivacySettings(loggedUserId: string) {
  const supabase = getSupabaseClient();
  
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("is_private, allow_messages, online_status")
    .eq("id", loggedUserId)
    .maybeSingle<Pick<ProfileRow, "is_private" | "allow_messages" | "online_status">>();

  if (error) {
    if (error.message.includes("is_private") || 
        error.message.includes("allow_messages") || 
        error.message.includes("online_status")) {
      throw new Error("Campos de privacidade nao existem no banco. Rode o SQL de migracao para privacidade no Supabase.");
    }
    throw new Error(error.message || "Nao foi possivel carregar as configuracoes de privacidade.");
  }

  return {
    isPrivate: profile?.is_private ?? false,
    allowMessages: profile?.allow_messages ?? true,
    onlineStatus: profile?.online_status ?? "online",
  };
}

export async function searchProfilesByUserName(
  query: string,
  options?: { excludeUserId?: string; limit?: number },
) {
  const normalizedQuery = query.trim();

  if (!normalizedQuery) {
    return [] as SearchProfileResult[];
  }

  const supabase = getSupabaseClient();
  const limit = options?.limit ?? 8;

  let searchQuery = supabase
    .from("profiles")
    .select("id, username, avatar_url, banner_type, banner_value, online_status")
    .ilike("username", `%${normalizedQuery}%`)
    .order("username", { ascending: true })
    .limit(limit);

  if (options?.excludeUserId) {
    searchQuery = searchQuery.neq("id", options.excludeUserId);
  }

  const { data, error } = await searchQuery.returns<SearchProfileRow[]>();

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map(mapSearchProfileRowToResult);
}

export async function listProfiles(options?: { excludeUserId?: string; limit?: number }) {
  const supabase = getSupabaseClient();
  const limit = Math.max(1, options?.limit ?? 200);

  let query = supabase
    .from("profiles")
    .select("id, username, avatar_url, banner_type, banner_value, online_status")
    .order("username", { ascending: true })
    .limit(limit);

  if (options?.excludeUserId) {
    query = query.neq("id", options.excludeUserId);
  }

  const { data, error } = await query.returns<SearchProfileRow[]>();

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map(mapSearchProfileRowToResult);
}

export async function listFollowingProfiles(profileId: string, options?: { limit?: number }) {
  const normalizedProfileId = normalizeProfileId(profileId);
  const limit = Math.max(1, options?.limit ?? 300);

  if (!normalizedProfileId) {
    return [] as SearchProfileResult[];
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("profile_follows")
    .select("following_profile_id")
    .eq("follower_profile_id", normalizedProfileId)
    .limit(limit)
    .returns<Pick<ProfileFollowRow, "following_profile_id">[]>();

  if (error) {
    throw new Error(formatProfileFollowErrorMessage(error.message));
  }

  return loadSearchProfilesByIds((data ?? []).map((row) => row.following_profile_id));
}

export async function listFollowerProfiles(profileId: string, options?: { limit?: number }) {
  const normalizedProfileId = normalizeProfileId(profileId);
  const limit = Math.max(1, options?.limit ?? 300);

  if (!normalizedProfileId) {
    return [] as SearchProfileResult[];
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("profile_follows")
    .select("follower_profile_id")
    .eq("following_profile_id", normalizedProfileId)
    .limit(limit)
    .returns<Pick<ProfileFollowRow, "follower_profile_id">[]>();

  if (error) {
    throw new Error(formatProfileFollowErrorMessage(error.message));
  }

  return loadSearchProfilesByIds((data ?? []).map((row) => row.follower_profile_id));
}

export async function getProfileByIdOrUserName(options: {
  id?: string | null;
  userName?: string | null;
}) {
  const supabase = getSupabaseClient();
  const normalizedId = options.id?.trim();
  const normalizedUserName = options.userName?.trim();
  const selectColumns = "*";

  if (normalizedId && isUuid(normalizedId)) {
    const { data: profileById, error: profileByIdError } = await supabase
      .from("profiles")
      .select(selectColumns)
      .eq("id", normalizedId)
      .maybeSingle<ProfileRow>();

    if (profileByIdError) {
      throw new Error(profileByIdError.message);
    }

    if (profileById) {
      return mapProfileToViewResult(profileById);
    }
  }

  if (!normalizedUserName) {
    return null as ProfileViewResult | null;
  }

  const { data: profileByUserName, error: profileByUserNameError } = await supabase
    .from("profiles")
    .select(selectColumns)
    .eq("username", normalizedUserName)
    .maybeSingle<ProfileRow>();

  if (profileByUserNameError) {
    throw new Error(profileByUserNameError.message);
  }

  return profileByUserName ? mapProfileToViewResult(profileByUserName) : null;
}

export async function getProfilesVisualByIds(profileIds: string[]) {
  const uniqueProfileIds = Array.from(
    new Set(profileIds.map((profileId) => profileId.trim()).filter(Boolean)),
  );

  if (uniqueProfileIds.length === 0) {
    return [] as ProfileVisualResult[];
  }

  const supabase = getSupabaseClient();

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, avatar_url, banner_type, banner_value, online_status")
    .in("id", uniqueProfileIds)
    .returns<ProfileVisualRow[]>();

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map(mapProfileVisualRowToResult);
}

export async function getProfilesVisualByUserNames(userNames: string[]) {
  const uniqueUserNames = Array.from(
    new Set(userNames.map((userName) => normalizeUserName(userName)).filter(Boolean)),
  );

  if (uniqueUserNames.length === 0) {
    return [] as ProfileVisualResult[];
  }

  const supabase = getSupabaseClient();

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, avatar_url, banner_type, banner_value, online_status")
    .in("username", uniqueUserNames)
    .returns<ProfileVisualRow[]>();

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map(mapProfileVisualRowToResult);
}

export async function getFollowedProfileIdsByTargets(options: {
  followerProfileId: string;
  targetProfileIds: string[];
}) {
  const followerProfileId = normalizeProfileId(options.followerProfileId);
  const targetProfileIds = Array.from(
    new Set(options.targetProfileIds.map((profileId) => normalizeProfileId(profileId)).filter(Boolean)),
  );

  if (!followerProfileId || targetProfileIds.length === 0) {
    return [] as string[];
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("profile_follows")
    .select("following_profile_id")
    .eq("follower_profile_id", followerProfileId)
    .in("following_profile_id", targetProfileIds)
    .returns<Pick<ProfileFollowRow, "following_profile_id">[]>();

  if (error) {
    throw new Error(formatProfileFollowErrorMessage(error.message));
  }

  return (data ?? []).map((row) => row.following_profile_id);
}

export async function getFollowedProfilesWithActiveStory(options: {
  followerProfileId: string;
  limit?: number;
}) {
  const followerProfileId = normalizeProfileId(options.followerProfileId);
  const limit = Math.max(1, options.limit ?? 30);

  if (!followerProfileId) {
    return [] as FollowedStoryProfileResult[];
  }

  const supabase = getSupabaseClient();
  const { data: follows, error: followsError } = await supabase
    .from("profile_follows")
    .select("following_profile_id")
    .eq("follower_profile_id", followerProfileId)
    .returns<Pick<ProfileFollowRow, "following_profile_id">[]>();

  if (followsError) {
    throw new Error(formatProfileFollowErrorMessage(followsError.message));
  }

  const followedProfileIds = Array.from(
    new Set(
      (follows ?? [])
        .map((follow) => normalizeProfileId(follow.following_profile_id))
        .filter(Boolean),
    ),
  );

  if (followedProfileIds.length === 0) {
    return [] as FollowedStoryProfileResult[];
  }

  const { data: profiles, error: profilesError } = await supabase
    .from("profiles")
    .select("id, username, avatar_url, banner_type, banner_value")
    .in("id", followedProfileIds)
    .neq("banner_value", "")
    .order("username", { ascending: true })
    .limit(limit)
    .returns<ProfileStoryRow[]>();

  if (profilesError) {
    throw new Error(profilesError.message);
  }

  return (profiles ?? [])
    .filter((profile) => {
      const normalizedBannerType = normalizeBannerType(profile.banner_type);
      const bannerValue = (profile.banner_value ?? "").trim();
      return Boolean(normalizedBannerType && bannerValue);
    })
    .map((profile) => ({
      avatarUrl: profile.avatar_url ?? "",
      id: profile.id,
      userName: profile.username,
    }));
}

export async function followProfile(options: {
  followerProfileId: string;
  followingProfileId: string;
}) {
  const followerProfileId = normalizeProfileId(options.followerProfileId);
  const followingProfileId = normalizeProfileId(options.followingProfileId);

  if (!followerProfileId || !followingProfileId || followerProfileId === followingProfileId) {
    throw new Error("Nao foi possivel seguir este usuario.");
  }

  const supabase = getSupabaseClient();
  const { error } = await supabase.from("profile_follows").upsert(
    {
      follower_profile_id: followerProfileId,
      following_profile_id: followingProfileId,
    },
    {
      onConflict: "follower_profile_id,following_profile_id",
    },
  );

  if (error) {
    throw new Error(formatProfileFollowErrorMessage(error.message));
  }
}

export async function unfollowProfile(options: {
  followerProfileId: string;
  followingProfileId: string;
}) {
  const followerProfileId = normalizeProfileId(options.followerProfileId);
  const followingProfileId = normalizeProfileId(options.followingProfileId);

  if (!followerProfileId || !followingProfileId || followerProfileId === followingProfileId) {
    throw new Error("Nao foi possivel deixar de seguir este usuario.");
  }

  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("profile_follows")
    .delete()
    .eq("follower_profile_id", followerProfileId)
    .eq("following_profile_id", followingProfileId);

  if (error) {
    throw new Error(formatProfileFollowErrorMessage(error.message));
  }
}

export function subscribeToProfileVisual(options: SubscribeToProfileVisualOptions) {
  const profileId = options.profileId.trim();

  if (!profileId) {
    return () => undefined;
  }

  const supabase = getSupabaseClient();
  const channel = supabase
    .channel(`profiles:visual:${profileId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        filter: `id=eq.${profileId}`,
        schema: "public",
        table: "profiles",
      },
      (payload) => {
        if (!isProfileVisualRow(payload.new)) {
          return;
        }

        options.onProfile(mapProfileVisualRowToResult(payload.new));
      },
    )
    .subscribe((status, error) => {
      options.onStatus?.(status, error?.message ?? null);
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}
