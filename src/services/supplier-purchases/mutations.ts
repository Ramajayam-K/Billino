"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  requireShopContext,
} from "./auth";
import {
  validateSupplier,
} from "@/validations/supplier";
import {
  parsePurchaseFormData,
  validatePurchase,
} from "@/validations/purchase";
import type {
  ActionResult,
  SupplierFormValues,
} from "@/types/supplier-purchase";

function friendlySupabaseError(
  error: {
    code?: string;
    message?: string;
  } | null,
  fallback: string,
) {
  if (!error) {
    return fallback;
  }

  if (error.code === "42501") {
    return "You do not have permission to perform this action.";
  }

  if (
    error.code === "23505" &&
    error.message
      ?.toLowerCase()
      .includes("supplier_invoice")
  ) {
    return "This supplier invoice number already exists for this supplier.";
  }

  if (
    error.message
      ?.toLowerCase()
      .includes("duplicate supplier invoice")
  ) {
    return "This supplier invoice number already exists for this supplier.";
  }

  if (
    error.message
      ?.toLowerCase()
      .includes("insufficient stock")
  ) {
    return "This purchase cannot be changed because some purchased stock has already been consumed.";
  }

  return fallback;
}

function supplierValues(
  formData: FormData,
): SupplierFormValues {
  return {
    name: String(
      formData.get("name") ?? "",
    ),
    contact_person: String(
      formData.get("contact_person") ?? "",
    ),
    mobile: String(
      formData.get("mobile") ?? "",
    ),
    email: String(
      formData.get("email") ?? "",
    ),
    gst_number: String(
      formData.get("gst_number") ?? "",
    ),
    tax_number: String(
      formData.get("tax_number") ?? "",
    ),
    address: String(
      formData.get("address") ?? "",
    ),
    opening_balance: String(
      formData.get("opening_balance") ??
        "0",
    ),
    credit_days: String(
      formData.get("credit_days") ?? "0",
    ),
    notes: String(
      formData.get("notes") ?? "",
    ),
    is_active:
      formData.get("is_active") !==
      "false",
  };
}

export async function createSupplierAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext(
        "supplier_manage",
      );

    const validation = validateSupplier(
      supplierValues(formData),
    );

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

    const { data, error } = await supabase
      .from("suppliers")
      .insert({
        shop_id: context.shopId,
        ...validation.data,
      })
      .select("id")
      .single();

    if (error || !data) {
      console.error(
        "Create supplier failed",
        error,
      );

      return {
        ok: false,
        message: friendlySupabaseError(
          error,
          "Unable to save supplier. Please try again.",
        ),
      };
    }

    revalidatePath("/suppliers");

    return {
      ok: true,
      id: data.id,
      message:
        "Supplier added successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to save supplier.",
    };
  }
}

export async function updateSupplierAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext(
        "supplier_manage",
      );

    const validation = validateSupplier(
      supplierValues(formData),
    );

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

    const { error } = await supabase
      .from("suppliers")
      .update(validation.data)
      .eq("shop_id", context.shopId)
      .eq("id", id);

    if (error) {
      console.error(
        "Update supplier failed",
        error,
      );

      return {
        ok: false,
        message: friendlySupabaseError(
          error,
          "Unable to update supplier.",
        ),
      };
    }

    revalidatePath("/suppliers");
    revalidatePath(`/suppliers/${id}`);

    return {
      ok: true,
      id,
      message:
        "Supplier updated successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to update supplier.",
    };
  }
}

export async function deleteSupplierAction(
  id: string,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext(
        "supplier_manage",
      );

    const supabase =
      await createClient();

    const { count, error: countError } =
      await supabase
        .from("purchases")
        .select("id", {
          count: "exact",
          head: true,
        })
        .eq("shop_id", context.shopId)
        .eq("supplier_id", id);

    if (countError) {
      throw countError;
    }

    if ((count ?? 0) > 0) {
      const { error } = await supabase
        .from("suppliers")
        .update({
          is_active: false,
        })
        .eq("shop_id", context.shopId)
        .eq("id", id);

      if (error) {
        throw error;
      }

      revalidatePath("/suppliers");

      return {
        ok: true,
        message:
          "Supplier archived successfully",
      };
    }

    const { error } = await supabase
      .from("suppliers")
      .delete()
      .eq("shop_id", context.shopId)
      .eq("id", id);

    if (error) {
      throw error;
    }

    revalidatePath("/suppliers");

    return {
      ok: true,
      message:
        "Supplier deleted successfully",
    };
  } catch (error) {
    console.error(
      "Delete supplier failed",
      error,
    );

    return {
      ok: false,
      message:
        "Unable to delete supplier.",
    };
  }
}

export async function createPurchaseAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext(
        "purchase_write",
      );

    const payload =
      parsePurchaseFormData(formData);

    if (!payload) {
      return {
        ok: false,
        message:
          "Invalid purchase form data.",
      };
    }

    const validation =
      validatePurchase(payload);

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

    const input = validation.data;

    const { data, error } =
      await supabase.rpc(
        "billnivo_create_purchase",
        {
          p_shop_id:
            context.shopId,
          p_branch_id:
            context.branchId,
          p_supplier_id:
            input.supplier_id,
          p_supplier_invoice_number:
            input.supplier_invoice_number,
          p_purchase_date:
            input.purchase_date,
          p_due_date:
            input.due_date,
          p_discount_amount:
            input.discount_amount,
          p_other_charges:
            input.other_charges,
          p_notes: input.notes,
          p_amount_paid:
            input.amount_paid,
          p_payment_method:
            input.payment_method,
          p_payment_reference:
            input.payment_reference,
          p_items: input.items,
        },
      );

    if (error) {
      console.error(
        "Create purchase RPC failed",
        error,
      );

      return {
        ok: false,
        message: friendlySupabaseError(
          error,
          "Unable to save purchase. Please try again.",
        ),
      };
    }

    const id =
      typeof data === "string"
        ? data
        : String(data);

    revalidatePath("/purchases");
    revalidatePath("/suppliers");

    return {
      ok: true,
      id,
      message:
        "Purchase recorded successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to save purchase.",
    };
  }
}

export async function updatePurchaseAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext(
        "purchase_write",
      );

    const payload =
      parsePurchaseFormData(formData);

    if (!payload) {
      return {
        ok: false,
        message:
          "Invalid purchase form data.",
      };
    }

    const validation =
      validatePurchase(payload);

    if (!validation.data) {
      return {
        ok: false,
        message:
          "Please correct the highlighted fields.",
        fieldErrors:
          validation.errors,
      };
    }

    const input = validation.data;
    const supabase =
      await createClient();

    const { error } = await supabase.rpc(
      "billnivo_update_purchase",
      {
        p_shop_id:
          context.shopId,
        p_purchase_id: id,
        p_supplier_id:
          input.supplier_id,
        p_supplier_invoice_number:
          input.supplier_invoice_number,
        p_purchase_date:
          input.purchase_date,
        p_due_date:
          input.due_date,
        p_discount_amount:
          input.discount_amount,
        p_other_charges:
          input.other_charges,
        p_notes: input.notes,
        p_items: input.items,
      },
    );

    if (error) {
      console.error(
        "Update purchase RPC failed",
        error,
      );

      return {
        ok: false,
        message: friendlySupabaseError(
          error,
          "Unable to update purchase.",
        ),
      };
    }

    revalidatePath("/purchases");
    revalidatePath(`/purchases/${id}`);
    revalidatePath("/suppliers");

    return {
      ok: true,
      id,
      message:
        "Purchase updated successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to update purchase.",
    };
  }
}

export async function cancelPurchaseAction(
  id: string,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext(
        "purchase_cancel",
      );

    const supabase =
      await createClient();

    const { error } = await supabase.rpc(
      "billnivo_cancel_purchase",
      {
        p_shop_id:
          context.shopId,
        p_purchase_id: id,
      },
    );

    if (error) {
      console.error(
        "Cancel purchase failed",
        error,
      );

      return {
        ok: false,
        message: friendlySupabaseError(
          error,
          "Unable to cancel purchase.",
        ),
      };
    }

    revalidatePath("/purchases");
    revalidatePath(`/purchases/${id}`);
    revalidatePath("/suppliers");

    return {
      ok: true,
      message:
        "Purchase cancelled successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to cancel purchase.",
    };
  }
}

export async function recordSupplierPaymentAction(
  purchaseId: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext("payment");

    const amount = String(
      formData.get("amount") ?? "",
    );
    const method = String(
      formData.get("payment_method") ??
        "",
    );
    const reference = String(
      formData.get("reference_number") ??
        "",
    );
    const date = String(
      formData.get("payment_date") ?? "",
    );
    const notes = String(
      formData.get("notes") ?? "",
    );

    if (!amount || Number(amount) <= 0) {
      return {
        ok: false,
        message:
          "Payment amount must be greater than zero.",
      };
    }

    if (
      ![
        "cash",
        "upi",
        "card",
        "bank",
      ].includes(method)
    ) {
      return {
        ok: false,
        message:
          "Select a valid payment method.",
      };
    }

    if (!date) {
      return {
        ok: false,
        message:
          "Payment date is required.",
      };
    }

    const supabase =
      await createClient();

    const { error } = await supabase.rpc(
      "billnivo_record_supplier_payment",
      {
        p_shop_id:
          context.shopId,
        p_purchase_id:
          purchaseId,
        p_amount: amount,
        p_payment_method: method,
        p_reference_number:
          reference.trim() || null,
        p_payment_date: date,
        p_notes:
          notes.trim() || null,
      },
    );

    if (error) {
      console.error(
        "Supplier payment failed",
        error,
      );

      const message =
        error.message
          ?.toLowerCase()
          .includes("greater than balance")
          ? "Payment amount cannot be greater than the purchase balance."
          : "Unable to record supplier payment.";

      return {
        ok: false,
        message,
      };
    }

    revalidatePath("/purchases");
    revalidatePath(
      `/purchases/${purchaseId}`,
    );
    revalidatePath("/suppliers");

    return {
      ok: true,
      message:
        "Payment recorded successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to record payment.",
    };
  }
}
