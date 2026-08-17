import "server-only";
import crypto from "node:crypto";

export function createShareToken() {
  return crypto.randomBytes(32).toString("hex");
}

export function hashShareToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function buildAbsoluteUrl(path: string) {
  const base = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  if (!base) throw new Error("NEXT_PUBLIC_APP_URL is required to generate invoice sharing links.");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}
