import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AuthRole } from "@/types/auth";
import type { MyProfile } from "@/types/profile";

interface ShopRelation {
  name: string;
  timezone: string | null;
}

interface BranchRelation {
  name: string;
  code: string | null;
}

function one<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

export async function getMyProfile(): Promise<MyProfile | null> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login?next=/profile");
  }

  const { data, error } = await supabase
    .from("shop_users")
    .select(
      "id,user_id,shop_id,branch_id,full_name,email,mobile,role,is_active,last_login_at,created_at,updated_at,deleted_at,shops!shop_users_shop_id_fkey(name,timezone),branches!shop_users_branch_id_fkey(name,code)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error("Unable to load your Billnivo profile.");
  }

  if (!data) return null;

  const shop = one(data.shops as unknown as ShopRelation | ShopRelation[] | null);
  const branch = one(
    data.branches as unknown as BranchRelation | BranchRelation[] | null,
  );

  return {
    authUserId: user.id,
    shopUserId: data.id,
    fullName: data.full_name || user.user_metadata?.full_name || user.email || "Billnivo User",
    email: user.email || data.email || "",
    mobile: data.mobile ?? null,
    role: data.role as AuthRole,
    isActive: Boolean(data.is_active),
    shopId: data.shop_id,
    shopName: shop?.name ?? "Billnivo Shop",
    shopTimezone: shop?.timezone ?? null,
    branchId: data.branch_id,
    branchName: branch?.name ?? "All Branches",
    branchCode: branch?.code ?? null,
    createdAt: data.created_at,
    updatedAt: data.updated_at ?? null,
    lastLoginAt: data.last_login_at ?? null,
  };
}
