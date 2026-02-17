import { getSupabaseClient } from "../../../lib/supabase";
import { getLoggedUser } from "./loggedUser";

type ProfileFollowRow = {
  follower_profile_id: string;
  following_profile_id: string;
};

type ProfileStoryRow = {
  background_color: string | null;
  created_at: string;
  expires_at: string;
  id: string;
  media_type: StoryMediaType;
  media_url: string | null;
  profile_id: string;
  text_overlay: string | null;
};
type StoryRow = {
  caption: string | null;
  created_at: string;
  expires_at: string;
  id: string;
  user_id: string;
};

type StoryMediaRow = {
  created_at: string;
  id: string;
  image_url: string | null;
  playback_url: string | null;
  poster_url: string | null;
  story_id: string;
  type: "image" | "video";
};

type ProfileStoryFeedProfileRow = {
  avatar_url: string | null;
  id: string;
  username: string;
};

type ProfileStoryFeedEntryRow = Pick<
  ProfileStoryRow,
  "background_color" | "created_at" | "media_type" | "media_url" | "profile_id" | "text_overlay"
>;

export type StoryMediaType = "gif" | "image" | "text" | "video";

export type StoryFeedItem = {
  avatarUrl: string;
  latestStoryBackgroundColor: string;
  latestStoryCreatedAt: string;
  latestStoryMediaType: StoryMediaType;
  latestStoryMediaUrl: string;
  latestStoryTextOverlay: string;
  profileId: string;
  userName: string;
};

export type ActiveStoryItem = {
  backgroundColor: string;
  createdAt: string;
  expiresAt: string;
  id: string;
  mediaType: StoryMediaType;
  mediaUrl: string;
  profileId: string;
  textOverlay: string;
};

const STORY_MEDIA_BUCKET = "story-media";
const MAX_STORY_MEDIA_SIZE_BYTES = 25 * 1024 * 1024;
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim() || "";
const isCloudflareStreamDisabled =
  String(import.meta.env.VITE_DISABLE_CF_STREAM || "true").toLowerCase() === "true";
const isCloudflareImagesDisabled =
  String(import.meta.env.VITE_DISABLE_CF_IMAGES || "true").toLowerCase() === "true";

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

function mapContentTypeToExtension(contentType: string, fallbackType: StoryMediaType) {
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

function formatStoryErrorMessage(rawMessage: string) {
  const normalizedMessage = rawMessage.toLowerCase();

  if (
    normalizedMessage.includes("profile_stories") &&
    (normalizedMessage.includes("schema cache") ||
      normalizedMessage.includes("could not find") ||
      normalizedMessage.includes("relation") ||
      normalizedMessage.includes("404"))
  ) {
    return "Tabela profile_stories nao encontrada. Rode o SQL 014_create_profile_stories.sql.";
  }

  if (
    normalizedMessage.includes("bucket") &&
    (normalizedMessage.includes("not found") || normalizedMessage.includes("does not exist"))
  ) {
    return "Bucket story-media nao encontrado. Rode o SQL 014_create_profile_stories.sql.";
  }

  return rawMessage || "Falha ao publicar story.";
}

async function getAuthHeader(profileIdHint?: string): Promise<Record<string, string>> {
  const supabase = getSupabaseClient();
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  const loggedUserId = getLoggedUser()?.id ?? "";
  const normalizedProfileIdHint = (profileIdHint ?? "").trim();

  if (accessToken) {
    return { Authorization: `Bearer ${accessToken}` };
  }

  if (normalizedProfileIdHint) {
    return { "x-profile-id": normalizedProfileIdHint };
  }

  if (loggedUserId) {
    return { "x-profile-id": loggedUserId };
  }

  return {};
}

function getCloudflarePlaybackUrl(uid: string) {
  const streamCustomerCode = import.meta.env.VITE_CLOUDFLARE_STREAM_CUSTOMER_CODE?.trim();

  if (!streamCustomerCode) {
    return "";
  }

  return `https://customer-${streamCustomerCode}.cloudflarestream.com/${uid}/manifest/video.m3u8`;
}

async function uploadStoryMediaDataUrl(options: {
  dataUrl: string;
  fallbackType: StoryMediaType;
  profileId: string;
}) {
  const supabase = getSupabaseClient();
  const normalizedDataUrl = options.dataUrl.trim();
  const response = await fetch(normalizedDataUrl);
  const blob = await response.blob();

  if (blob.size <= 0) {
    throw new Error("Arquivo de story vazio.");
  }

  if (blob.size > MAX_STORY_MEDIA_SIZE_BYTES) {
    throw new Error("Arquivo de story muito grande. Limite de 25MB.");
  }

  const contentType = blob.type || getContentTypeFromDataUrl(normalizedDataUrl);
  const fileExtension = mapContentTypeToExtension(contentType, options.fallbackType);
  const uniqueId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const filePath = `${options.profileId}/${Date.now()}-${uniqueId}.${fileExtension}`;

  const { error } = await supabase.storage.from(STORY_MEDIA_BUCKET).upload(filePath, blob, {
    cacheControl: "3600",
    contentType: contentType || undefined,
    upsert: false,
  });

  if (error) {
    throw new Error(formatStoryErrorMessage(error.message));
  }

  const { data } = supabase.storage.from(STORY_MEDIA_BUCKET).getPublicUrl(filePath);
  const publicUrl = data.publicUrl?.trim();

  if (!publicUrl) {
    throw new Error("Nao foi possivel gerar URL publica do story.");
  }

  return publicUrl;
}

export async function createProfileStory(options: {
  backgroundColor?: string;
  expiresInHours?: number;
  mediaType: StoryMediaType;
  mediaUrl?: string;
  profileId: string;
  textOverlay?: string;
}) {
  if (apiBaseUrl) {
    return createProfileStoryViaApi(options);
  }

  const profileId = normalizeProfileId(options.profileId);
  const mediaType = options.mediaType;
  const textOverlay = (options.textOverlay ?? "").trim();
  const expiresInHours = Math.max(1, options.expiresInHours ?? 24);
  const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000).toISOString();

  if (!profileId) {
    throw new Error("Usuario invalido para publicar story.");
  }

  let mediaUrl = (options.mediaUrl ?? "").trim();

  if (mediaType === "text") {
    if (!textOverlay) {
      throw new Error("Escreva algo para publicar um story de texto.");
    }

    mediaUrl = "";
  } else {
    if (!mediaUrl) {
      throw new Error("Selecione uma imagem, gif ou video para publicar no story.");
    }

    if (isDataUrl(mediaUrl)) {
      mediaUrl = await uploadStoryMediaDataUrl({
        dataUrl: mediaUrl,
        fallbackType: mediaType,
        profileId,
      });
    }
  }

  const supabase = getSupabaseClient();

  const { error } = await supabase.from("profile_stories").insert({
    background_color: options.backgroundColor?.trim() || null,
    expires_at: expiresAt,
    media_type: mediaType,
    media_url: mediaUrl || null,
    profile_id: profileId,
    text_overlay: textOverlay || null,
  });

  if (error) {
    throw new Error(formatStoryErrorMessage(error.message));
  }
}

async function createProfileStoryViaApi(options: {
  backgroundColor?: string;
  expiresInHours?: number;
  mediaType: StoryMediaType;
  mediaUrl?: string;
  profileId: string;
  textOverlay?: string;
}) {
  const supabase = getSupabaseClient();
  const profileId = normalizeProfileId(options.profileId);
  const authHeader = await getAuthHeader(profileId);
  const textOverlay = (options.textOverlay ?? "").trim();
  const expiresInHours = Math.max(1, options.expiresInHours ?? 24);
  const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000).toISOString();

  const { data: storyRow, error: storyError } = await supabase
    .from("stories")
    .insert({
      caption: textOverlay || null,
      created_at: new Date().toISOString(),
      expires_at: expiresAt,
      user_id: profileId,
      visibility: "public",
    })
    .select("id")
    .single<{ id: string }>();

  if (storyError || !storyRow) {
    throw new Error(formatStoryErrorMessage(storyError?.message || "Falha ao criar story."));
  }

  if (options.mediaType === "text") {
    const { error } = await supabase.from("story_media").insert({
      story_id: storyRow.id,
      owner_user_id: profileId,
      type: "image",
      provider: "r2",
      provider_id: `text-${storyRow.id}`,
      image_url: "",
      poster_url: "",
      mime_type: "text/plain",
      status: "ready",
    });

    if (error) {
      throw new Error(formatStoryErrorMessage(error.message));
    }

    return;
  }

  const rawMediaUrl = (options.mediaUrl ?? "").trim();

  if (!rawMediaUrl) {
    throw new Error("Selecione uma midia para publicar.");
  }

  const blob = isDataUrl(rawMediaUrl)
    ? await (await fetch(rawMediaUrl)).blob()
    : await (await fetch(rawMediaUrl)).blob();

  if (options.mediaType === "video") {
    if (isCloudflareStreamDisabled) {
      const fallbackDataUrl = isDataUrl(rawMediaUrl) ? rawMediaUrl : "";
      const fallbackVideoUrl = fallbackDataUrl
        ? await uploadStoryMediaDataUrl({
            dataUrl: fallbackDataUrl,
            fallbackType: "video",
            profileId,
          })
        : rawMediaUrl;

      const { error: fallbackInsertError } = await supabase.from("story_media").insert({
        story_id: storyRow.id,
        owner_user_id: profileId,
        type: "video",
        provider: "r2",
        provider_id: `video-fallback-${storyRow.id}`,
        playback_url: fallbackVideoUrl,
        poster_url: "",
        mime_type: "video/mp4",
        status: "ready",
      });

      if (fallbackInsertError) {
        throw new Error(formatStoryErrorMessage(fallbackInsertError.message));
      }

      return;
    }

    const directUploadResponse = await fetch(`${apiBaseUrl}/media/stream/direct-upload`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeader,
      },
      body: JSON.stringify({ maxDurationSeconds: 120 }),
    });

    if (!directUploadResponse.ok) {
      throw new Error("Falha ao iniciar upload de video no Cloudflare Stream.");
    }

    const directUploadPayload = await directUploadResponse.json();
    const uploadRequest = await fetch(directUploadPayload.uploadURL, {
      body: blob,
      method: "PUT",
    });

    if (!uploadRequest.ok) {
      throw new Error("Falha no upload direto do video.");
    }

    const confirmResponse = await fetch(`${apiBaseUrl}/media/stream/confirm`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeader,
      },
      body: JSON.stringify({
        storyId: storyRow.id,
        uploadToken: directUploadPayload.uploadToken,
      }),
    });

    if (!confirmResponse.ok) {
      throw new Error("Falha ao confirmar upload de video.");
    }

    return;
  }

  if (isCloudflareImagesDisabled) {
    const fallbackDataUrl = isDataUrl(rawMediaUrl) ? rawMediaUrl : "";
    const fallbackImageUrl = fallbackDataUrl
      ? await uploadStoryMediaDataUrl({
          dataUrl: fallbackDataUrl,
          fallbackType: "image",
          profileId,
        })
      : rawMediaUrl;

    const { error: fallbackInsertError } = await supabase.from("story_media").insert({
      story_id: storyRow.id,
      owner_user_id: profileId,
      type: "image",
      provider: "r2",
      provider_id: `image-fallback-${storyRow.id}`,
      image_url: fallbackImageUrl,
      poster_url: fallbackImageUrl,
      mime_type: "image/jpeg",
      status: "ready",
    });

    if (fallbackInsertError) {
      throw new Error(formatStoryErrorMessage(fallbackInsertError.message));
    }

    return;
  }

  const imageDirectUploadResponse = await fetch(`${apiBaseUrl}/media/images/direct-upload`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader,
    },
    body: JSON.stringify({}),
  });

  if (!imageDirectUploadResponse.ok) {
    const fallbackDataUrl = isDataUrl(rawMediaUrl) ? rawMediaUrl : "";
    const fallbackImageUrl = fallbackDataUrl
      ? await uploadStoryMediaDataUrl({
          dataUrl: fallbackDataUrl,
          fallbackType: "image",
          profileId,
        })
      : rawMediaUrl;

    const { error: fallbackInsertError } = await supabase.from("story_media").insert({
      story_id: storyRow.id,
      owner_user_id: profileId,
      type: "image",
      provider: "r2",
      provider_id: `image-fallback-${storyRow.id}`,
      image_url: fallbackImageUrl,
      poster_url: fallbackImageUrl,
      mime_type: "image/jpeg",
      status: "ready",
    });

    if (fallbackInsertError) {
      throw new Error(formatStoryErrorMessage(fallbackInsertError.message));
    }

    return;
  }

  const imageDirectUploadPayload = await imageDirectUploadResponse.json();
  const imageFormData = new FormData();
  imageFormData.append("file", blob, "story-image");

  const imageUploadRequest = await fetch(imageDirectUploadPayload.uploadURL, {
    body: imageFormData,
    method: "POST",
  });

  if (!imageUploadRequest.ok) {
    throw new Error("Falha no upload direto da imagem.");
  }

  const imageConfirmResponse = await fetch(`${apiBaseUrl}/media/images/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader,
    },
    body: JSON.stringify({
      storyId: storyRow.id,
      uploadToken: imageDirectUploadPayload.uploadToken,
    }),
  });

  if (!imageConfirmResponse.ok) {
    throw new Error("Falha ao confirmar upload de imagem.");
  }
}

export async function getFollowedStoryFeed(options: {
  followerProfileId: string;
  limitProfiles?: number;
}) {
  if (apiBaseUrl) {
    return getFollowedStoryFeedViaApi(options);
  }

  const followerProfileId = normalizeProfileId(options.followerProfileId);
  const limitProfiles = Math.max(1, options.limitProfiles ?? 40);

  if (!followerProfileId) {
    return [] as StoryFeedItem[];
  }

  const supabase = getSupabaseClient();
  const { data: follows, error: followsError } = await supabase
    .from("profile_follows")
    .select("following_profile_id")
    .eq("follower_profile_id", followerProfileId)
    .returns<Pick<ProfileFollowRow, "following_profile_id">[]>();

  if (followsError) {
    throw new Error(formatStoryErrorMessage(followsError.message));
  }

  const followedProfileIds = Array.from(
    new Set(
      [
        followerProfileId,
        ...(follows ?? [])
          .map((follow) => normalizeProfileId(follow.following_profile_id))
          .filter(Boolean),
      ],
    ),
  );

  const nowIso = new Date().toISOString();
  const { data: stories, error: storiesError } = await supabase
    .from("profile_stories")
    .select("profile_id, created_at, media_type, media_url, background_color, text_overlay")
    .in("profile_id", followedProfileIds)
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: false })
    .limit(limitProfiles * 20)
    .returns<ProfileStoryFeedEntryRow[]>();

  if (storiesError) {
    throw new Error(formatStoryErrorMessage(storiesError.message));
  }

  const latestStoryByProfileId = new Map<string, ProfileStoryFeedEntryRow>();

  (stories ?? []).forEach((story) => {
    if (!latestStoryByProfileId.has(story.profile_id)) {
      latestStoryByProfileId.set(story.profile_id, story);
    }
  });

  const profileIdsWithStory = Array.from(latestStoryByProfileId.keys());

  if (profileIdsWithStory.length === 0) {
    return [] as StoryFeedItem[];
  }

  const { data: profiles, error: profilesError } = await supabase
    .from("profiles")
    .select("id, username, avatar_url")
    .in("id", profileIdsWithStory)
    .returns<ProfileStoryFeedProfileRow[]>();

  if (profilesError) {
    throw new Error(formatStoryErrorMessage(profilesError.message));
  }

  return (profiles ?? [])
    .map((profile) => ({
      avatarUrl: profile.avatar_url ?? "",
      latestStoryBackgroundColor:
        latestStoryByProfileId.get(profile.id)?.background_color ?? "#101010",
      latestStoryCreatedAt: latestStoryByProfileId.get(profile.id)?.created_at ?? "",
      latestStoryMediaType: latestStoryByProfileId.get(profile.id)?.media_type ?? "image",
      latestStoryMediaUrl: latestStoryByProfileId.get(profile.id)?.media_url ?? "",
      latestStoryTextOverlay: latestStoryByProfileId.get(profile.id)?.text_overlay ?? "",
      profileId: profile.id,
      userName: profile.username,
    }))
    .filter((item) => Boolean(item.latestStoryCreatedAt))
    .sort(
      (left, right) => {
        if (left.profileId === followerProfileId && right.profileId !== followerProfileId) {
          return -1;
        }

        if (right.profileId === followerProfileId && left.profileId !== followerProfileId) {
          return 1;
        }

        return Date.parse(right.latestStoryCreatedAt) - Date.parse(left.latestStoryCreatedAt);
      },
    )
    .slice(0, limitProfiles);
}

async function getFollowedStoryFeedViaApi(options: {
  followerProfileId: string;
  limitProfiles?: number;
}) {
  const limitProfiles = Math.max(1, options.limitProfiles ?? 10);
  const authHeader = await getAuthHeader(options.followerProfileId);
  const response = await fetch(`${apiBaseUrl}/stories/feed?limit=${limitProfiles}`, {
    headers: {
      ...authHeader,
    },
    method: "GET",
  });

  if (!response.ok) {
    throw new Error("Falha ao carregar feed de stories pelo backend.");
  }

  const payload = await response.json();
  const items = Array.isArray(payload?.items) ? payload.items : [];
  const uniqueProfileMap = new Map<string, StoryFeedItem>();

  items.forEach((item: any) => {
    const media = item?.media;

    if (!item?.user_id || !media) {
      return;
    }

    if (uniqueProfileMap.has(item.user_id)) {
      return;
    }

    const mediaType = media.type === "video" ? "video" : "image";
    uniqueProfileMap.set(item.user_id, {
      avatarUrl: "",
      latestStoryBackgroundColor: "#101010",
      latestStoryCreatedAt: item.created_at || new Date().toISOString(),
      latestStoryMediaType: mediaType,
      latestStoryMediaUrl:
        media.playback_url ||
        media.image_url ||
        getCloudflarePlaybackUrl(media.provider_id) ||
        "",
      latestStoryTextOverlay: item.caption || "",
      profileId: item.user_id,
      userName: item.user_id.slice(0, 8),
    });
  });

  const profileIds = [...uniqueProfileMap.keys()];

  if (profileIds.length > 0) {
    const supabase = getSupabaseClient();
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, username, avatar_url")
      .in("id", profileIds);

    (profiles || []).forEach((profile: any) => {
      const storyItem = uniqueProfileMap.get(profile.id);

      if (!storyItem) {
        return;
      }

      storyItem.userName = profile.username || storyItem.userName;
      storyItem.avatarUrl = profile.avatar_url || "";
    });
  }

  return [...uniqueProfileMap.values()];
}

export function subscribeToStoryFeed(options: {
  followerProfileId: string;
  onChange: () => void;
  onStatus?: (isRealtimeSubscribed: boolean) => void;
}) {
  const followerProfileId = normalizeProfileId(options.followerProfileId);

  if (!followerProfileId) {
    options.onStatus?.(false);
    return () => undefined;
  }

  const supabase = getSupabaseClient();
  const realtimeStatus = {
    follows: false,
    stories: false,
  };

  function updateStatus(channelKey: keyof typeof realtimeStatus, status: string) {
    realtimeStatus[channelKey] = status === "SUBSCRIBED";
    options.onStatus?.(realtimeStatus.follows || realtimeStatus.stories);
  }

  const storiesChannel = supabase
    .channel(`stories:feed:stories:${followerProfileId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "profile_stories",
      },
      () => {
        options.onChange();
      },
    )
    .subscribe((status) => {
      updateStatus("stories", status);
    });

  const followsChannel = supabase
    .channel(`stories:feed:follows:${followerProfileId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        filter: `follower_profile_id=eq.${followerProfileId}`,
        schema: "public",
        table: "profile_follows",
      },
      () => {
        options.onChange();
      },
    )
    .subscribe((status) => {
      updateStatus("follows", status);
    });

  return () => {
    options.onStatus?.(false);
    void supabase.removeChannel(storiesChannel);
    void supabase.removeChannel(followsChannel);
  };
}

export async function listActiveStoriesByProfile(profileId: string): Promise<ActiveStoryItem[]> {
  const normalizedProfileId = normalizeProfileId(profileId);

  if (!normalizedProfileId) {
    return [] as ActiveStoryItem[];
  }

  const supabase = getSupabaseClient();
  const nowIso = new Date().toISOString();
  const { data: stories, error: storiesError } = await supabase
    .from("stories")
    .select("id, user_id, created_at, expires_at, caption")
    .eq("user_id", normalizedProfileId)
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: true })
    .returns<StoryRow[]>();

  if (!storiesError && stories) {
    const storyIds = stories.map((story) => story.id);

    if (storyIds.length === 0) {
      return [] as ActiveStoryItem[];
    }

    const { data: mediaRows, error: mediaError } = await supabase
      .from("story_media")
      .select("id, story_id, type, playback_url, image_url, poster_url, created_at")
      .in("story_id", storyIds)
      .order("created_at", { ascending: true })
      .returns<StoryMediaRow[]>();

    if (!mediaError && mediaRows) {
      const mediaByStoryId = new Map<string, StoryMediaRow>();

      mediaRows.forEach((mediaRow) => {
        if (!mediaByStoryId.has(mediaRow.story_id)) {
          mediaByStoryId.set(mediaRow.story_id, mediaRow);
        }
      });

      return stories
        .map((story) => {
          const media = mediaByStoryId.get(story.id);

          if (!media) {
            return null;
          }

          const mediaUrl =
            media.playback_url?.trim() ||
            media.image_url?.trim() ||
            media.poster_url?.trim() ||
            "";
          const isTextStory = mediaUrl.length === 0 && Boolean(story.caption?.trim());

          return {
            backgroundColor: "#101010",
            createdAt: story.created_at,
            expiresAt: story.expires_at,
            id: story.id,
            mediaType: isTextStory ? "text" : media.type,
            mediaUrl,
            profileId: story.user_id,
            textOverlay: story.caption?.trim() || "",
          } as ActiveStoryItem;
        })
        .filter((story): story is ActiveStoryItem => Boolean(story));
    }
  }

  const { data: legacyStories, error: legacyError } = await supabase
    .from("profile_stories")
    .select(
      "id, profile_id, media_type, media_url, text_overlay, background_color, created_at, expires_at",
    )
    .eq("profile_id", normalizedProfileId)
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: true })
    .returns<ProfileStoryRow[]>();

  if (legacyError) {
    throw new Error(formatStoryErrorMessage(legacyError.message));
  }

  return (legacyStories ?? []).map((story) => ({
    backgroundColor: story.background_color ?? "#101010",
    createdAt: story.created_at,
    expiresAt: story.expires_at,
    id: story.id,
    mediaType: story.media_type,
    mediaUrl: story.media_url ?? "",
    profileId: story.profile_id,
    textOverlay: story.text_overlay ?? "",
  }));
}

function getStoryStoragePathFromPublicUrl(mediaUrl: string) {
  const normalizedUrl = mediaUrl.trim();

  if (!normalizedUrl) {
    return null;
  }

  const marker = `/storage/v1/object/public/${STORY_MEDIA_BUCKET}/`;
  const markerIndex = normalizedUrl.indexOf(marker);

  if (markerIndex === -1) {
    return null;
  }

  const pathStart = markerIndex + marker.length;
  const pathWithQuery = normalizedUrl.slice(pathStart);
  const [path] = pathWithQuery.split("?");

  return path || null;
}

export async function deleteProfileStory(options: { profileId: string; storyId: string }) {
  const profileId = normalizeProfileId(options.profileId);
  const storyId = options.storyId.trim();

  if (!profileId || !storyId) {
    throw new Error("Story invalido para excluir.");
  }

  const supabase = getSupabaseClient();
  const { data: storyRowNew, error: storyErrorNew } = await supabase
    .from("stories")
    .select("id, user_id")
    .eq("id", storyId)
    .eq("user_id", profileId)
    .maybeSingle<{ id: string; user_id: string }>();

  if (storyErrorNew) {
    throw new Error(formatStoryErrorMessage(storyErrorNew.message));
  }

  if (storyRowNew) {
    const { error: deleteNewError } = await supabase
      .from("stories")
      .delete()
      .eq("id", storyId)
      .eq("user_id", profileId);

    if (deleteNewError) {
      throw new Error(formatStoryErrorMessage(deleteNewError.message));
    }

    return;
  }

  const { data: storyRowLegacy, error: storyErrorLegacy } = await supabase
    .from("profile_stories")
    .select("id, profile_id, media_url")
    .eq("id", storyId)
    .eq("profile_id", profileId)
    .maybeSingle<{ id: string; media_url: string | null; profile_id: string }>();

  if (storyErrorLegacy) {
    throw new Error(formatStoryErrorMessage(storyErrorLegacy.message));
  }

  if (!storyRowLegacy) {
    throw new Error("Story nao encontrado.");
  }

  const { error: deleteError } = await supabase
    .from("profile_stories")
    .delete()
    .eq("id", storyId)
    .eq("profile_id", profileId);

  if (deleteError) {
    throw new Error(formatStoryErrorMessage(deleteError.message));
  }

  const storagePath = getStoryStoragePathFromPublicUrl(storyRowLegacy.media_url ?? "");

  if (storagePath) {
    await supabase.storage.from(STORY_MEDIA_BUCKET).remove([storagePath]);
  }
}

export async function updateProfileStoryCaption(options: {
  caption: string;
  profileId: string;
  storyId: string;
}) {
  const profileId = normalizeProfileId(options.profileId);
  const storyId = options.storyId.trim();
  const caption = options.caption.trim();

  if (!profileId || !storyId) {
    throw new Error("Story invalido para editar.");
  }

  const supabase = getSupabaseClient();

  const { data: storyRowNew, error: storyErrorNew } = await supabase
    .from("stories")
    .select("id, user_id")
    .eq("id", storyId)
    .eq("user_id", profileId)
    .maybeSingle<{ id: string; user_id: string }>();

  if (storyErrorNew) {
    throw new Error(formatStoryErrorMessage(storyErrorNew.message));
  }

  if (storyRowNew) {
    const { error: updateNewError } = await supabase
      .from("stories")
      .update({
        caption: caption || null,
      })
      .eq("id", storyId)
      .eq("user_id", profileId);

    if (updateNewError) {
      throw new Error(formatStoryErrorMessage(updateNewError.message));
    }

    return;
  }

  const { error: updateLegacyError } = await supabase
    .from("profile_stories")
    .update({
      text_overlay: caption || null,
    })
    .eq("id", storyId)
    .eq("profile_id", profileId);

  if (updateLegacyError) {
    throw new Error(formatStoryErrorMessage(updateLegacyError.message));
  }
}
