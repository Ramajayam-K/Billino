import { logSupabaseError } from "@/lib/supabase-error";

export interface ActionErrorResult {
  ok: false;
  message: string;
  fieldErrors?: Record<string, string>;
}

const USER_SAFE_MESSAGES = [
  "already exists", "is required", "must be", "invalid", "not found",
  "permission", "access denied", "cannot", "too large", "image file",
  "select ", "branch code", "sku", "barcode",
];

export function toUserMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  if (!(error instanceof Error)) return fallback;
  const message = error.message?.trim();
  if (!message) return fallback;
  const lower = message.toLowerCase();
  return USER_SAFE_MESSAGES.some((text) => lower.includes(text)) ? message : fallback;
}

export function actionFailure(error: unknown, context: string, fallback = "Something went wrong. Please try again."): ActionErrorResult {
  logSupabaseError(context, error);
  return { ok: false, message: toUserMessage(error, fallback) };
}
