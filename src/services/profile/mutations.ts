"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  profileFormDataToValues,
  validateProfile,
} from "@/validations/profile";
import type { ProfileActionResult } from "@/types/profile";

function friendlyProfileError(error: unknown) {
  const value = error as { code?: string; message?: string };
  const message = value?.message?.toLowerCase() ?? "";

  if (
    value?.code === "42501" ||
    message.includes("permission") ||
    message.includes("not allowed")
  ) {
    return "Your profile could not be updated with the current session.";
  }

  if (
    message.includes("jwt") ||
    message.includes("session")
  ) {
    return "Your session has expired. Please sign in again.";
  }

  return "Unable to update profile. Please try again.";
}

export async function updateMyProfileAction(
  formData: FormData,
): Promise<ProfileActionResult> {
  const values = profileFormDataToValues(formData);
  const validation = validateProfile(values);

  if (!validation.data) {
    return {
      ok: false,
      message: "Please correct the highlighted fields.",
      fieldErrors: validation.errors,
    };
  }

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        ok: false,
        message: "Your session has expired. Please sign in again.",
      };
    }

    const { error } = await supabase.rpc("billnivo_update_my_profile", {
      p_full_name: validation.data.fullName,
      p_mobile: validation.data.mobile || null,
    });

    if (error) {
      return {
        ok: false,
        message: friendlyProfileError(error),
      };
    }

    // Keep Supabase Auth display metadata aligned with shop_users.
    // Email/login identity is intentionally not changed here.
    const { error: metadataError } = await supabase.auth.updateUser({
      data: {
        full_name: validation.data.fullName,
      },
    });

    if (metadataError) {
      // The database profile is already safely updated.
      // Do not expose the raw Auth error to the user.
      console.warn("[Billnivo] Auth display metadata refresh failed.");
    }

    revalidatePath("/profile");
    revalidatePath("/", "layout");

    return {
      ok: true,
      message: "Profile updated successfully.",
    };
  } catch {
    return {
      ok: false,
      message: "Unable to update profile. Please try again.",
    };
  }
}
