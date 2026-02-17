const CF_API_BASE = "https://api.cloudflare.com/client/v4";

function getCloudflareConfig() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;

  if (!accountId || !apiToken) {
    throw new Error("Cloudflare envs missing (CLOUDFLARE_ACCOUNT_ID/CLOUDFLARE_API_TOKEN)");
  }

  return { accountId, apiToken };
}

async function cfFetch(path, init = {}) {
  const { accountId, apiToken } = getCloudflareConfig();
  const response = await fetch(`${CF_API_BASE}/accounts/${accountId}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });

  const json = await response.json().catch(() => ({}));

  if (!response.ok || json?.success === false) {
    throw new Error(json?.errors?.[0]?.message || `Cloudflare request failed: ${response.status}`);
  }

  return json.result;
}

export async function createStreamDirectUpload({ maxDurationSeconds = 120, expirySeconds = 3600, metadata = {} }) {
  return cfFetch("/stream/direct_upload", {
    method: "POST",
    body: JSON.stringify({
      maxDurationSeconds,
      expiry: new Date(Date.now() + expirySeconds * 1000).toISOString(),
      meta: metadata,
    }),
  });
}

export async function getStreamVideo(uid) {
  return cfFetch(`/stream/${uid}`, { method: "GET" });
}

export async function createImageDirectUpload({ requireSignedURLs = false, metadata = {} }) {
  return cfFetch("/images/v2/direct_upload", {
    method: "POST",
    body: JSON.stringify({ requireSignedURLs, metadata }),
  });
}

export async function getImageDetails(imageId) {
  return cfFetch(`/images/v1/${imageId}`, { method: "GET" });
}
