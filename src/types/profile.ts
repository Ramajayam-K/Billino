import type { AuthRole } from "@/types/auth";

export interface MyProfile {
  authUserId: string;
  shopUserId: string;
  fullName: string;
  email: string;
  mobile: string | null;
  role: AuthRole;
  isActive: boolean;
  shopId: string;
  shopName: string;
  shopTimezone: string | null;
  branchId: string | null;
  branchName: string;
  branchCode: string | null;
  createdAt: string;
  updatedAt: string | null;
  lastLoginAt: string | null;
}

export interface ProfileActionResult {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string>;
}

export type ProfileThemePreference = "light" | "dark" | "system";
