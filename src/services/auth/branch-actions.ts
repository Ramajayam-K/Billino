"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface HeaderBranchActionResult {
  ok: boolean;
  message: string;
}

export async function setHeaderBranchAction(
  branchId: string | null,
): Promise<HeaderBranchActionResult> {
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

    const { data: membership, error: membershipError } = await supabase
      .from("shop_users")
      .select("id,shop_id,role")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (membershipError || !membership) {
      return {
        ok: false,
        message: "Unable to load your branch access.",
      };
    }

    if (membership.role !== "owner" && membership.role !== "admin") {
      return {
        ok: false,
        message: "Your branch assignment is managed by an administrator.",
      };
    }

    if (branchId) {
      const { data: branch, error: branchError } = await supabase
        .from("branches")
        .select("id")
        .eq("id", branchId)
        .eq("shop_id", membership.shop_id)
        .eq("is_active", true)
        .maybeSingle();

      if (branchError || !branch) {
        return {
          ok: false,
          message: "Select a valid active branch.",
        };
      }
    }

    const { error } = await supabase
      .from("shop_users")
      .update({
        branch_id: branchId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", membership.id)
      .eq("user_id", user.id);

    if (error) {
      return {
        ok: false,
        message: "Unable to change branch. Please try again.",
      };
    }

    revalidatePath("/", "layout");

    return {
      ok: true,
      message: branchId
        ? "Working branch changed successfully."
        : "Switched to all branches.",
    };
  } catch {
    return {
      ok: false,
      message: "Unable to change branch. Please try again.",
    };
  }
}
