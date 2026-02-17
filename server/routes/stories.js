import express from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { supabaseAdmin } from "../lib/supabaseAdmin.js";

export const storiesRouter = express.Router();

storiesRouter.get("/feed", requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(20, Math.max(1, Number(req.query.limit || 10)));
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor : null;

    const { data: followRows, error: followError } = await supabaseAdmin
      .from("profile_follows")
      .select("following_profile_id")
      .eq("follower_profile_id", req.user.id);

    if (followError) {
      throw followError;
    }

    const profileIds = [
      req.user.id,
      ...(followRows || []).map((row) => row.following_profile_id).filter(Boolean),
    ];

    let storiesQuery = supabaseAdmin
      .from("stories")
      .select("id,user_id,created_at,expires_at,caption,visibility")
      .in("user_id", profileIds)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(limit);

    if (cursor) {
      storiesQuery = storiesQuery.lt("created_at", cursor);
    }

    const { data: stories, error: storiesError } = await storiesQuery;

    if (storiesError) {
      throw storiesError;
    }

    const storyIds = (stories || []).map((story) => story.id);

    let mediaByStoryId = {};

    if (storyIds.length > 0) {
      const { data: mediaRows, error: mediaError } = await supabaseAdmin
        .from("story_media")
        .select("id,story_id,type,provider,provider_id,playback_url,image_url,poster_url,duration_ms,width,height,mime_type,status,created_at")
        .in("story_id", storyIds)
        .order("created_at", { ascending: false });

      if (mediaError) {
        throw mediaError;
      }

      mediaByStoryId = (mediaRows || []).reduce((acc, row) => {
        if (!acc[row.story_id]) {
          acc[row.story_id] = row;
        }
        return acc;
      }, {});
    }

    const nextCursor = stories && stories.length === limit ? stories[stories.length - 1].created_at : null;

    res.json({
      items: (stories || []).map((story) => ({
        id: story.id,
        user_id: story.user_id,
        created_at: story.created_at,
        expires_at: story.expires_at,
        caption: story.caption,
        visibility: story.visibility,
        media: mediaByStoryId[story.id] || null,
      })),
      nextCursor,
    });
  } catch (error) {
    next(error);
  }
});
