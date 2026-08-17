import "server-only";

import { createClient } from "@/lib/supabase/server";
import {
  getBrandAccessContext,
  requireBrandPermission,
} from "@/services/brands/auth";
import type {
  BrandFilters,
  BrandListItem,
  BrandListResult,
  BrandStats,
} from "@/types/brand";

function cleanText(value?: string) {
  const text = value?.trim() ?? "";
  return text || null;
}

export async function getBrandList(
  filters: BrandFilters,
): Promise<BrandListResult> {
  await requireBrandPermission("view");

  const supabase = await createClient();

  const page = Math.max(
    1,
    filters.page ?? 1,
  );

  const pageSize = Math.min(
    100,
    Math.max(5, filters.pageSize ?? 10),
  );

  const { data, error } =
    await supabase.rpc(
      "billnivo_brand_list",
      {
        p_query: cleanText(
          filters.query,
        ),
        p_status:
          filters.status ?? "all",
        p_sort:
          filters.sort ?? "newest",
        p_page: page,
        p_page_size: pageSize,
      },
    );

  if (error) {
    throw new Error(
      "Unable to load brands. Please try again.",
    );
  }

  const payload = (data ?? {}) as {
    brands?: BrandListItem[];
    count?: number;
    page?: number;
    page_size?: number;
    total_pages?: number;
  };

  return {
    brands: (payload.brands ??
      []).map((brand) => ({
      ...brand,
      product_count: Number(
        brand.product_count ?? 0,
      ),
    })),
    count: Number(payload.count ?? 0),
    page: Number(payload.page ?? page),
    pageSize: Number(
      payload.page_size ?? pageSize,
    ),
    totalPages: Math.max(
      1,
      Number(
        payload.total_pages ?? 1,
      ),
    ),
  };
}

export async function getBrandStats():
  Promise<BrandStats> {
  await requireBrandPermission("view");

  const supabase = await createClient();

  const { data, error } =
    await supabase.rpc(
      "billnivo_brand_stats",
    );

  if (error) {
    throw new Error(
      "Unable to load brand statistics.",
    );
  }

  const payload = (data ?? {}) as {
    total_brands?: number;
    active_brands?: number;
    inactive_brands?: number;
    products_with_brands?: number;
  };

  return {
    totalBrands: Number(
      payload.total_brands ?? 0,
    ),
    activeBrands: Number(
      payload.active_brands ?? 0,
    ),
    inactiveBrands: Number(
      payload.inactive_brands ?? 0,
    ),
    productsWithBrands: Number(
      payload.products_with_brands ?? 0,
    ),
  };
}

export async function getBrandById(
  id: string,
): Promise<BrandListItem | null> {
  const { shopId } =
    await requireBrandPermission("view");

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("brands")
    .select(
      "id,shop_id,name,code,logo_url,description,is_active,created_at,updated_at",
    )
    .eq("id", id)
    .eq("shop_id", shopId)
    .maybeSingle();

  if (error) {
    throw new Error(
      "Unable to load brand.",
    );
  }

  if (!data) return null;

  const {
    count,
    error: countError,
  } = await supabase
    .from("products")
    .select("id", {
      count: "exact",
      head: true,
    })
    .eq("shop_id", shopId)
    .eq("brand_id", id);

  if (countError) {
    throw new Error(
      "Unable to load brand product count.",
    );
  }

  return {
    ...(data as Omit<
      BrandListItem,
      "product_count"
    >),
    product_count: count ?? 0,
  };
}

export async function getBrandPagePermissions() {
  const context =
    await getBrandAccessContext();

  return context.permissions;
}
