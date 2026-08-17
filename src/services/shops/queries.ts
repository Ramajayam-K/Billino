import "server-only";

import { createClient } from "@/lib/supabase/server";
import { assertShopScope, requireShopPermission } from "@/services/shops/auth";
import type {
  ShopFilterOptions,
  ShopFilters,
  ShopListResult,
  ShopRecord,
  ShopStats,
} from "@/types/shop";

type ShopDbRow = {
  id: string;
  name: string;
  owner_name: string | null;
  business_type: string | null;
  mobile: string | null;
  email: string | null;
  gst_number: string | null;
  tax_number: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postal_code: string | null;
  currency: string | null;
  financial_year_start: string | null;
  invoice_prefix: string | null;
  logo_url: string | null;
  status: "active" | "inactive" | "suspended";
  timezone: string | null;
  created_at: string;
  updated_at: string;
};

const SELECT_FIELDS =
  "id,name,owner_name,business_type,mobile,email,gst_number,tax_number,address,city,state,country,postal_code,currency,financial_year_start,invoice_prefix,logo_url,status,timezone,created_at,updated_at";

function mapShop(row: ShopDbRow): ShopRecord {
  return {
    id: row.id,
    name: row.name,
    ownerName: row.owner_name ?? "",
    businessType: row.business_type ?? "",
    mobile: row.mobile ?? "",
    email: row.email ?? "",
    gstNumber: row.gst_number ?? "",
    taxNumber: row.tax_number ?? "",
    address: row.address ?? "",
    city: row.city ?? "",
    state: row.state ?? "",
    country: row.country ?? "India",
    postalCode: row.postal_code ?? "",
    currency: row.currency ?? "INR",
    financialYearStart: row.financial_year_start ?? "April",
    invoicePrefix: row.invoice_prefix ?? "INV",
    logoUrl: row.logo_url,
    status: row.status,
    timezone: row.timezone ?? "Asia/Kolkata",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getShopList(filters: ShopFilters = {}): Promise<ShopListResult> {
  const context = await requireShopPermission("view");
  const supabase = await createClient();
  const pageSize = Math.min(Math.max(filters.pageSize ?? 10, 5), 50);
  const page = Math.max(filters.page ?? 1, 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase.from("shops").select(SELECT_FIELDS, { count: "exact" });
  if (!context.scopeAllShops) query = query.eq("id", context.shopId);

  const search = filters.query?.trim();
  if (search) {
    const safe = search.replace(/[(),]/g, " ").trim();
    query = query.or(
      `name.ilike.%${safe}%,owner_name.ilike.%${safe}%,mobile.ilike.%${safe}%,email.ilike.%${safe}%,gst_number.ilike.%${safe}%`,
    );
  }
  if (filters.businessType && filters.businessType !== "all") {
    query = query.eq("business_type", filters.businessType);
  }
  if (filters.status && filters.status !== "all") query = query.eq("status", filters.status);
  if (filters.city && filters.city !== "all") query = query.eq("city", filters.city);

  const sort = filters.sort ?? "created_desc";
  if (sort === "name_asc") query = query.order("name", { ascending: true });
  else if (sort === "name_desc") query = query.order("name", { ascending: false });
  else if (sort === "city_asc") query = query.order("city", { ascending: true, nullsFirst: false });
  else if (sort === "created_asc") query = query.order("created_at", { ascending: true });
  else query = query.order("created_at", { ascending: false });

  const { data, error, count } = await query.range(from, to);
  if (error) {
    console.error("Shop list query failed", error);
    throw new Error("Unable to load shops.");
  }

  const total = count ?? 0;
  return {
    rows: ((data ?? []) as ShopDbRow[]).map(mapShop),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getShopById(id: string): Promise<ShopRecord | null> {
  const context = await requireShopPermission("view");
  assertShopScope(context, id);
  const supabase = await createClient();
  const { data, error } = await supabase.from("shops").select(SELECT_FIELDS).eq("id", id).maybeSingle();

  if (error) {
    console.error("Shop detail query failed", error);
    throw new Error("Unable to load shop details.");
  }
  return data ? mapShop(data as ShopDbRow) : null;
}

export async function getShopStats(): Promise<ShopStats> {
  const context = await requireShopPermission("view");
  const supabase = await createClient();

  if (!context.scopeAllShops) {
    const { data, error } = await supabase.from("shops").select("status").eq("id", context.shopId).maybeSingle();
    if (error) throw new Error("Unable to load shop statistics.");
    return {
      total: data ? 1 : 0,
      active: data?.status === "active" ? 1 : 0,
      inactive: data?.status === "inactive" ? 1 : 0,
      suspended: data?.status === "suspended" ? 1 : 0,
    };
  }

  const { data, error } = await supabase.rpc("billnivo_shop_stats");
  if (error) {
    console.error("Shop stats RPC failed", error);
    throw new Error("Unable to load shop statistics.");
  }
  const row = (data ?? {}) as Record<string, number>;
  return {
    total: Number(row.total ?? 0),
    active: Number(row.active ?? 0),
    inactive: Number(row.inactive ?? 0),
    suspended: Number(row.suspended ?? 0),
  };
}

export async function getShopFilterOptions(): Promise<ShopFilterOptions> {
  const context = await requireShopPermission("view");
  const supabase = await createClient();

  if (!context.scopeAllShops) {
    const { data } = await supabase
      .from("shops")
      .select("business_type,city")
      .eq("id", context.shopId)
      .maybeSingle();
    return {
      businessTypes: data?.business_type ? [data.business_type] : [],
      cities: data?.city ? [data.city] : [],
    };
  }

  const { data, error } = await supabase.rpc("billnivo_shop_filter_options");
  if (error) {
    console.error("Shop filter options RPC failed", error);
    return { businessTypes: [], cities: [] };
  }
  const value = (data ?? {}) as { business_types?: string[]; cities?: string[] };
  return {
    businessTypes: value.business_types ?? [],
    cities: value.cities ?? [],
  };
}
