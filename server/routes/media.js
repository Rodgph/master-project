import express from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { createImageDirectUpload, createStreamDirectUpload, getImageDetails, getStreamVideo } from "../lib/cloudflare.js";
import { signUploadToken, verifyUploadToken } from "../utils/uploadToken.js";
import { supabaseAdmin } from "../lib/supabaseAdmin.js";

export const mediaRouter = express.Router();

mediaRouter.post("/stream/direct-upload", requireAuth, async (req, res, next) => {
  try {
    const result = await createStreamDirectUpload({
      maxDurationSeconds: Number(req.body?.maxDurationSeconds || 120),
      metadata: { user_id: req.user.id },
    });

    const token = signUploadToken({
      kind: "cf_stream",
      providerId: result.uid,
      userId: req.user.id,
    });

    res.json({
      provider: "cf_stream",
      providerId: result.uid,
      uploadURL: result.uploadURL,
      uploadToken: token,
    });
  } catch (error) {
    next(error);
  }
});

mediaRouter.post("/stream/confirm", requireAuth, async (req, res, next) => {
  try {
    const { uploadToken, storyId } = req.body || {};
    const tokenPayload = verifyUploadToken(uploadToken);

    if (!tokenPayload || tokenPayload.kind !== "cf_stream" || tokenPayload.userId !== req.user.id) {
      return res.status(400).json({ error: "Invalid upload token" });
    }

    const streamVideo = await getStreamVideo(tokenPayload.providerId);
    const playback = streamVideo?.playback?.hls || streamVideo?.preview;
    const poster = streamVideo?.thumbnail || null;

    const insertPayload = {
      story_id: storyId || null,
      type: "video",
      provider: "cf_stream",
      provider_id: tokenPayload.providerId,
      playback_url: playback || null,
      poster_url: poster,
      duration_ms: Math.round((streamVideo.duration || 0) * 1000),
      width: streamVideo.input?.width || null,
      height: streamVideo.input?.height || null,
      size_bytes: streamVideo.size || null,
      mime_type: streamVideo.input?.type || null,
      owner_user_id: req.user.id,
      status: streamVideo.status?.state || "uploaded",
    };

    const { data, error } = await supabaseAdmin
      .from("story_media")
      .insert(insertPayload)
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    res.json({ media: data });
  } catch (error) {
    next(error);
  }
});

mediaRouter.post("/images/direct-upload", requireAuth, async (req, res, next) => {
  try {
    const result = await createImageDirectUpload({ metadata: { user_id: req.user.id } });

    const token = signUploadToken({
      kind: "cf_images",
      providerId: result.id,
      userId: req.user.id,
    });

    res.json({
      provider: "cf_images",
      providerId: result.id,
      uploadURL: result.uploadURL,
      uploadToken: token,
    });
  } catch (error) {
    next(error);
  }
});

mediaRouter.post("/images/confirm", requireAuth, async (req, res, next) => {
  try {
    const { uploadToken, storyId } = req.body || {};
    const tokenPayload = verifyUploadToken(uploadToken);

    if (!tokenPayload || tokenPayload.kind !== "cf_images" || tokenPayload.userId !== req.user.id) {
      return res.status(400).json({ error: "Invalid upload token" });
    }

    const imageDetails = await getImageDetails(tokenPayload.providerId);
    const variants = Array.isArray(imageDetails?.variants) ? imageDetails.variants : [];
    const imageUrl = variants[0] || null;

    const { data, error } = await supabaseAdmin
      .from("story_media")
      .insert({
        story_id: storyId || null,
        type: "image",
        provider: "cf_images",
        provider_id: tokenPayload.providerId,
        image_url: imageUrl,
        owner_user_id: req.user.id,
        width: imageDetails?.meta?.width || null,
        height: imageDetails?.meta?.height || null,
        size_bytes: imageDetails?.meta?.size || null,
        mime_type: imageDetails?.meta?.format || null,
        status: "ready",
      })
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    res.json({ media: data, variants });
  } catch (error) {
    next(error);
  }
});

mediaRouter.post("/webhooks/cloudflare/stream", async (req, res, next) => {
  try {
    const body = req.body || {};
    const uid = body?.uid || body?.meta?.uid || null;
    const status = body?.status?.state || body?.status || null;

    if (!uid) {
      return res.status(202).json({ ok: true });
    }

    const streamVideo = await getStreamVideo(uid);
    const playback = streamVideo?.playback?.hls || streamVideo?.preview || null;
    const poster = streamVideo?.thumbnail || null;

    await supabaseAdmin
      .from("story_media")
      .update({
        playback_url: playback,
        poster_url: poster,
        duration_ms: Math.round((streamVideo.duration || 0) * 1000),
        status: status || streamVideo.status?.state || "ready",
      })
      .eq("provider", "cf_stream")
      .eq("provider_id", uid);

    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});
