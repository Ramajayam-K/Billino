import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  ShopContext,
  ShopRole,
} from "@/types/supplier-purchase";

export type ModulePermission =
  | "read"
  | "supplier_manage"
  | "purchase_write"
  | "purchase_cancel"
  | "payment";

const permissions: Record<
  ModulePermission,
  ShopRole[]
> = {
  read: [
    "owner",
    "admin",
    "manager",
    "inventory",
    "accountant",
  ],
  supplier_manage: [
    "owner",
    "admin",
    "manager",
  ],
  purchase_write: [
    "owner",
    "admin",
    "manager",
    "inventory",
  ],
  purchase_cancel: [
    "owner",
    "admin",
    "manager",
  ],
  payment: [
    "owner",
    "admin",
    "manager",
    "accountant",
  ],
};

export async function requireShopContext(
  permission: ModulePermission = "read",
): Promise<ShopContext> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("shop_users lookup failed", error);
    throw new Error(
      "Unable to verify your Billnivo account.",
    );
  }

  if (!membership) {
    throw new Error(
      "No active shop is assigned to this account.",
    );
  }

  const role = membership.role as ShopRole;

  if (!permissions[permission].includes(role)) {
    throw new Error(
      "You do not have permission to perform this action.",
    );
  }

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id,
    role,
  };
}
