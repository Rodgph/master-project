/*
  Idempotent migration scaffold:
  - Pull legacy media URLs from profile_stories/media_url
  - Upload to Cloudflare Stream/Images
  - Upsert into stories/story_media with provider metadata
*/
import { createClient } from "@supabase/supabase-js";

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRole) {
    throw new Error("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
  }

  const supabase = createClient(supabaseUrl, serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: legacyStories, error } = await supabase
    .from("profile_stories")
    .select("id, profile_id, created_at, expires_at, text_overlay, media_type, media_url")
    .not("media_url", "is", null)
    .limit(500);

  if (error) {
    throw error;
  }

  console.log(`[migration] found ${legacyStories?.length || 0} legacy stories`);
  console.log("Implement Cloudflare upload loop here (stream/images) with upsert by provider_id.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
