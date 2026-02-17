import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceRole) {
  console.warn("[api] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing");
}

export const supabaseAdmin = createClient(supabaseUrl || "", supabaseServiceRole || "", {
  auth: { persistSession: false, autoRefreshToken: false },
});

export async function getUserFromBearerToken(token) {
  if (!token) {
    return null;
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);

  if (error || !data?.user) {
    return null;
  }

  return data.user;
}
