import crypto from "crypto";

const secret = process.env.UPLOAD_TOKEN_SECRET || "dev-upload-secret";

function base64url(input) {
  return Buffer.from(input).toString("base64url");
}

export function signUploadToken(payload) {
  const body = {
    ...payload,
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 30,
  };
  const encoded = base64url(JSON.stringify(body));
  const signature = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyUploadToken(token) {
  const [encoded, signature] = String(token || "").split(".");
  if (!encoded || !signature) {
    return null;
  }

  const expected = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  if (signature !== expected) {
    return null;
  }

  const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  if (!payload?.exp || Date.now() > payload.exp) {
    return null;
  }

  return payload;
}
