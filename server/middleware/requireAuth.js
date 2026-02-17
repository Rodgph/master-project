import { getUserFromBearerToken, supabaseAdmin } from "../lib/supabaseAdmin.js";

export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const profileIdHeader = String(req.headers["x-profile-id"] || "").trim();

  if (token) {
    const user = await getUserFromBearerToken(token);

    if (!user) {
      return res.status(401).json({ error: "Invalid token" });
    }

    req.user = user;
    req.accessToken = token;
    return next();
  }

  if (!profileIdHeader) {
    return res.status(401).json({ error: "Missing bearer token or x-profile-id" });
  }

  const allowUnsafeProfileHeader =
    String(process.env.ALLOW_UNSAFE_PROFILE_HEADER || "true").toLowerCase() === "true";

  if (allowUnsafeProfileHeader) {
    req.user = { id: profileIdHeader };
    req.accessToken = "";
    return next();
  }

  const { data: profile, error } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("id", profileIdHeader)
    .maybeSingle();

  if (error || !profile) {
    return res.status(401).json({
      error: "Invalid x-profile-id",
      details: error?.message || "profile not found",
    });
  }

  req.user = { id: profileIdHeader };
  req.accessToken = "";
  next();
}
