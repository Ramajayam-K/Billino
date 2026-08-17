import "server-only";

import { createClient } from "@/lib/supabase/server";
import { getUnitAccessContext, requireUnitPermission } from "@/services/units/auth";
import type {
  UnitFilters,
  UnitListResult,
  UnitRecord,
  UnitStats,
} from "@/types/unit";

function clean(value?: string) {
  const text = value?.trim() ?? "";
  return text || null;
}

export async function getUnitList(filters: UnitFilters): Promise<UnitListResult> {
  await requireUnitPermission("view");

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 10));
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("billnivo_unit_list", {
    p_query: clean(filters.query),
    p_status: filters.status ?? "all",
    p_sort: filters.sort ?? "newest",
    p_page: page,
    p_page_size: pageSize,
  });

  if (error) {
    throw new Error("Unable to load units. Please try again.");
  }

  const payload = (data ?? {}) as {
    units?: UnitRecord[];
    count?: number;
    page?: number;
    page_size?: number;
    total_pages?: number;
  };

  return {
    units: (payload.units ?? []).map((unit) => ({
      ...unit,
      product_count: Number(unit.product_count ?? 0),
    })),
    count: Number(payload.count ?? 0),
    page: Number(payload.page ?? page),
    pageSize: Number(payload.page_size ?? pageSize),
    totalPages: Math.max(1, Number(payload.total_pages ?? 1)),
  };
}

export async function getUnitStats(): Promise<UnitStats> {
  await requireUnitPermission("view");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_unit_stats");

  if (error) {
    throw new Error("Unable to load unit statistics.");
  }

  const payload = (data ?? {}) as {
    total_units?: number;
    active_units?: number;
    inactive_units?: number;
    products_using_units?: number;
  };

  return {
    totalUnits: Number(payload.total_units ?? 0),
    activeUnits: Number(payload.active_units ?? 0),
    inactiveUnits: Number(payload.inactive_units ?? 0),
    productsUsingUnits: Number(payload.products_using_units ?? 0),
  };
}

export async function getUnitById(id: string): Promise<UnitRecord | null> {
  const { shopId } = await requireUnitPermission("view");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("units")
    .select("id,shop_id,name,short_name,description,is_active,created_at,updated_at")
    .eq("id", id)
    .eq("shop_id", shopId)
    .maybeSingle();

  if (error) throw new Error("Unable to load unit.");
  if (!data) return null;

  const { count, error: countError } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shopId)
    .eq("unit_id", id);

  if (countError) throw new Error("Unable to load unit product count.");

  return {
    ...(data as Omit<UnitRecord, "product_count">),
    product_count: count ?? 0,
  };
}

export async function getUnitPagePermissions() {
  const context = await getUnitAccessContext();
  return context.permissions;
}
