import "server-only";

export interface SupabaseLikeError {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
  status?: number | null;
  name?: string | null;
}

export interface FriendlyDataError {
  title: string;
  description: string;
  technicalCode?: string;
}

export function getSupabaseError(error: unknown): SupabaseLikeError {
  if (error instanceof Error) {
    const value = error as Error & SupabaseLikeError;
    return {
      name: value.name,
      code: value.code ?? null,
      message: value.message || "Unknown error",
      details: value.details ?? null,
      hint: value.hint ?? null,
      status: value.status ?? null,
    };
  }

  if (error && typeof error === "object") {
    const value = error as SupabaseLikeError;
    return {
      name: value.name ?? null,
      code: value.code ?? null,
      message: value.message ?? "Unknown error",
      details: value.details ?? null,
      hint: value.hint ?? null,
      status: value.status ?? null,
    };
  }

  return { message: String(error ?? "Unknown error") };
}

export function logSupabaseError(context: string, error: unknown) {
  const value = getSupabaseError(error);
  const parts = [
    `[Billnivo] ${context}`,
    value.code ? `code=${value.code}` : null,
    value.status ? `status=${value.status}` : null,
    value.message ? `message=${value.message}` : null,
    value.details ? `details=${value.details}` : null,
    value.hint ? `hint=${value.hint}` : null,
  ].filter(Boolean);

  // console.error is intentionally avoided for handled data/API errors because
  // Next.js development mode displays console.error as a red error overlay.
  console.warn(parts.join(" | "));
}

export function makeDataError(message: string, error: unknown): Error & SupabaseLikeError {
  const source = getSupabaseError(error);
  const wrapped = new Error(message) as Error & SupabaseLikeError;
  wrapped.code = source.code ?? null;
  wrapped.details = source.details ?? source.message ?? null;
  wrapped.hint = source.hint ?? null;
  wrapped.status = source.status ?? null;
  return wrapped;
}

export function friendlyDataError(error: unknown, area: string): FriendlyDataError {
  const value = getSupabaseError(error);
  const text = `${value.code ?? ""} ${value.message ?? ""} ${value.details ?? ""}`.toLowerCase();

  if (text.includes("pgrst202") || text.includes("could not find the function") || text.includes("schema cache")) {
    return {
      title: `${area} needs a database update`,
      description: "A required Billnivo database function is not installed yet. Apply the included Supabase runtime migration and refresh this page.",
      technicalCode: value.code ?? undefined,
    };
  }

  if (text.includes("permission denied") || text.includes("not authorized") || text.includes("42501")) {
    return {
      title: `Unable to open ${area}`,
      description: "Your account does not have access to this data. Ask an Owner or Admin to review your module and action permissions.",
      technicalCode: value.code ?? undefined,
    };
  }

  if (text.includes("no active shop") || text.includes("no active shop membership")) {
    return {
      title: "No active shop access",
      description: "Your account is not assigned to an active shop. Ask an Owner or Admin to update your shop assignment.",
      technicalCode: value.code ?? undefined,
    };
  }

  return {
    title: `Unable to load ${area}`,
    description: "We could not load this information right now. Please retry. If the problem continues, ask an administrator to verify the Supabase migrations and permissions.",
    technicalCode: value.code ?? undefined,
  };
}

export function isMissingRpc(error: unknown) {
  const value = getSupabaseError(error);
  const message = `${value.message ?? ""} ${value.details ?? ""}`.toLowerCase();
  return value.code === "PGRST202" || value.code === "42883" || message.includes("could not find the function") || message.includes("does not exist");
}
