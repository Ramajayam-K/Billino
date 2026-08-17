"use server";

import {
  revalidatePath,
} from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  requireBrandPermission,
} from "@/services/brands/auth";
import {
  brandFormDataToValues,
  validateBrand,
} from "@/validations/brand";
import type {
  BrandActionResult,
} from "@/types/brand";

function friendlyError(
  error: unknown,
): string {
  const value = error as {
    code?: string;
    message?: string;
    details?: string;
  };

  const message =
    value?.message?.trim() ?? "";

  const lower =
    message.toLowerCase();

  if (
    value?.code === "23505" ||
    lower.includes("already exists") ||
    lower.includes("duplicate")
  ) {
    if (lower.includes("code")) {
      return "Brand code already exists.";
    }

    return "Brand already exists.";
  }

  if (
    lower.includes("permission") ||
    value?.code === "42501"
  ) {
    return "You do not have permission to perform this action.";
  }

  if (lower.includes("required")) {
    return message;
  }

  if (lower.includes("not found")) {
    return "Brand could not be found.";
  }

  return "Unable to save brand. Please try again.";
}

function logoPathFromUrl(
  value: string | null | undefined,
) {
  if (!value) return null;

  const marker =
    "/storage/v1/object/public/brand-logos/";

  const index = value.indexOf(marker);

  if (index < 0) return null;

  return decodeURIComponent(
    value.slice(
      index + marker.length,
    ),
  );
}

async function uploadBrandLogo(
  file: File | null,
  shopId: string,
) {
  if (!file || file.size === 0) {
    return null;
  }

  const allowed = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/svg+xml",
  ];

  if (!allowed.includes(file.type)) {
    throw new Error(
      "Brand logo must be PNG, JPG, WEBP or SVG.",
    );
  }

  if (
    file.size >
    2 * 1024 * 1024
  ) {
    throw new Error(
      "Brand logo must be 2 MB or smaller.",
    );
  }

  const extension =
    file.name
      .split(".")
      .pop()
      ?.toLowerCase() || "png";

  const path =
    `${shopId}/${crypto.randomUUID()}.${extension}`;

  const supabase = await createClient();

  const { error } =
    await supabase.storage
      .from("brand-logos")
      .upload(path, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type,
      });

  if (error) {
    throw new Error(
      "Unable to upload brand logo.",
    );
  }

  const { data } =
    supabase.storage
      .from("brand-logos")
      .getPublicUrl(path);

  return {
    path,
    url: data.publicUrl,
  };
}

async function removeLogo(
  path: string | null,
) {
  if (!path) return;

  const supabase = await createClient();

  await supabase.storage
    .from("brand-logos")
    .remove([path]);
}

async function saveBrand(
  id: string | null,
  formData: FormData,
): Promise<BrandActionResult> {
  let uploadedPath: string | null =
    null;

  try {
    const context =
      await requireBrandPermission(
        id ? "update" : "create",
      );

    const values =
      brandFormDataToValues(
        formData,
      );

    const validation =
      validateBrand(values);

    if (!validation.data) {
      return {
        ok: false,
        message:
          "Please correct the highlighted fields.",
        fieldErrors:
          validation.errors,
      };
    }

    const supabase =
      await createClient();

    let existingLogo:
      | string
      | null = null;

    if (id) {
      const {
        data: existing,
        error: existingError,
      } = await supabase
        .from("brands")
        .select("id,logo_url")
        .eq("id", id)
        .eq(
          "shop_id",
          context.shopId,
        )
        .maybeSingle();

      if (
        existingError ||
        !existing
      ) {
        return {
          ok: false,
          message:
            "Brand could not be found.",
        };
      }

      existingLogo =
        existing.logo_url ?? null;
    }

    const logo = formData.get(
      "logo",
    );

    const uploaded =
      logo instanceof File &&
      logo.size > 0
        ? await uploadBrandLogo(
            logo,
            context.shopId,
          )
        : null;

    uploadedPath =
      uploaded?.path ?? null;

    const payload = {
      name: validation.data.name,
      code:
        validation.data.code ||
        null,
      description:
        validation.data
          .description || null,
      is_active:
        validation.data.isActive,
      ...(uploaded
        ? {
            logo_url:
              uploaded.url,
          }
        : {}),
      updated_at:
        new Date().toISOString(),
    };

    if (id) {
      const { error } =
        await supabase
          .from("brands")
          .update(payload)
          .eq("id", id)
          .eq(
            "shop_id",
            context.shopId,
          );

      if (error) {
        await removeLogo(
          uploadedPath,
        );

        return {
          ok: false,
          message:
            friendlyError(error),
        };
      }

      if (uploaded) {
        await removeLogo(
          logoPathFromUrl(
            existingLogo,
          ),
        );
      }
    } else {
      const {
        data,
        error,
      } = await supabase
        .from("brands")
        .insert({
          ...payload,
          shop_id:
            context.shopId,
        })
        .select("id")
        .single();

      if (error) {
        await removeLogo(
          uploadedPath,
        );

        return {
          ok: false,
          message:
            friendlyError(error),
        };
      }

      id = data.id;
    }

    revalidatePath("/brands");
    revalidatePath("/products");

    if (id) {
      revalidatePath(
        `/brands/${id}`,
      );

      revalidatePath(
        `/brands/${id}/edit`,
      );
    }

    return {
      ok: true,
      id: id ?? undefined,
      message: formData.get(
        "_mode",
      ) === "edit"
        ? "Brand updated successfully"
        : "Brand added successfully",
    };
  } catch (error) {
    await removeLogo(
      uploadedPath,
    );

    const raw =
      error instanceof Error
        ? error.message
        : "";

    if (
      raw.includes(
        "Brand logo",
      )
    ) {
      return {
        ok: false,
        message: raw,
      };
    }

    return {
      ok: false,
      message:
        friendlyError(error),
    };
  }
}

export async function createBrandAction(
  formData: FormData,
) {
  return saveBrand(
    null,
    formData,
  );
}

export async function updateBrandAction(
  id: string,
  formData: FormData,
) {
  return saveBrand(
    id,
    formData,
  );
}

export async function setBrandActiveAction(
  id: string,
  active: boolean,
): Promise<BrandActionResult> {
  try {
    const { shopId } =
      await requireBrandPermission(
        "update",
      );

    const supabase =
      await createClient();

    const { error } =
      await supabase
        .from("brands")
        .update({
          is_active: active,
          updated_at:
            new Date().toISOString(),
        })
        .eq("id", id)
        .eq("shop_id", shopId);

    if (error) {
      return {
        ok: false,
        message:
          "Unable to update brand status. Please try again.",
      };
    }

    revalidatePath("/brands");
    revalidatePath(
      `/brands/${id}`,
    );
    revalidatePath("/products");

    return {
      ok: true,
      message: active
        ? "Brand activated successfully"
        : "Brand deactivated successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        friendlyError(error),
    };
  }
}

export async function deleteBrandAction(
  id: string,
): Promise<BrandActionResult> {
  try {
    await requireBrandPermission(
      "delete",
    );

    const supabase =
      await createClient();

    const {
      data: existing,
    } = await supabase
      .from("brands")
      .select("logo_url")
      .eq("id", id)
      .maybeSingle();

    const { data, error } =
      await supabase.rpc(
        "billnivo_delete_or_archive_brand",
        {
          p_brand_id: id,
        },
      );

    if (error) {
      return {
        ok: false,
        message:
          friendlyError(error),
      };
    }

    const result = (data ??
      {}) as {
      action?:
        | "deleted"
        | "archived";
    };

    if (
      result.action ===
      "deleted"
    ) {
      await removeLogo(
        logoPathFromUrl(
          existing?.logo_url,
        ),
      );
    }

    revalidatePath("/brands");
    revalidatePath("/products");

    return {
      ok: true,
      message:
        result.action ===
        "deleted"
          ? "Brand deleted successfully"
          : "Brand is used by products and was archived instead.",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        friendlyError(error),
    };
  }
}
