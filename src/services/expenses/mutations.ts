"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireExpenseContext } from "@/services/expenses/auth";
import {
  validateCategoryName,
  validateExpenseFormData,
  validateReceipt,
} from "@/validations/expense";
import type {
  ExpenseActionResult,
} from "@/types/expense";

const RECEIPT_BUCKET =
  "expense-receipts";

function safeFileName(
  name: string,
) {
  const base =
    name
      .split(/[\\/]/)
      .pop() ??
    "receipt";

  return base
    .replace(
      /[^a-zA-Z0-9._-]/g,
      "-",
    )
    .replace(/-+/g, "-")
    .slice(-120);
}

async function uploadReceipt(
  shopId: string,
  expenseId: string,
  file: File,
) {
  const supabase =
    await createClient();

  const path =
    `${shopId}/${expenseId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;

  const bytes =
    new Uint8Array(
      await file.arrayBuffer(),
    );

  const { error } =
    await supabase.storage
      .from(
        RECEIPT_BUCKET,
      )
      .upload(
        path,
        bytes,
        {
          contentType:
            file.type,
          upsert: false,
        },
      );

  if (error) {
    console.error(
      "Expense receipt upload failed",
      {
        message:
          error.message ??
          null,
      },
    );

    throw new Error(
      "Unable to upload the receipt. Please try again.",
    );
  }

  return path;
}

export async function saveExpenseAction(
  formData: FormData,
): Promise<ExpenseActionResult> {
  try {
    const requestedId =
      String(
        formData.get("id") ??
          "",
      ).trim();

    // IMPORTANT:
    // New record requires can_create.
    // Existing record requires can_update.
    const ctx =
      await requireExpenseContext(
        requestedId
          ? "update"
          : "create",
      );

    const {
      value,
      fieldErrors,
    } =
      validateExpenseFormData(
        formData,
      );

    const fileValue =
      formData.get("receipt");

    const file =
      fileValue instanceof File
        ? fileValue
        : null;

    const fileError =
      validateReceipt(file);

    if (fileError) {
      fieldErrors.receipt =
        fileError;
    }

    if (
      !value ||
      Object.keys(
        fieldErrors,
      ).length
    ) {
      return {
        ok: false,
        message:
          "Please correct the highlighted fields.",
        fieldErrors,
      };
    }

    const supabase =
      await createClient();

    const expenseId =
      requestedId ||
      crypto.randomUUID();

    let receiptPath:
      string | null = null;

    if (
      file &&
      file.size > 0
    ) {
      receiptPath =
        await uploadReceipt(
          ctx.shopId,
          expenseId,
          file,
        );
    }

    const { error } =
      await supabase.rpc(
        "billnivo_save_expense",
        {
          p_expense_id:
            expenseId,
          p_title:
            value.title,
          p_category_id:
            value.categoryId,
          p_amount:
            value.amount,
          p_expense_date:
            value.expenseDate,
          p_payment_method:
            value.paymentMethod,
          p_reference_number:
            value.referenceNumber,
          p_notes:
            value.notes,
          p_receipt_path:
            receiptPath,
        },
      );

    if (error) {
      if (receiptPath) {
        await supabase.storage
          .from(
            RECEIPT_BUCKET,
          )
          .remove([
            receiptPath,
          ]);
      }

      console.error(
        "Save expense failed",
        {
          code:
            error.code ??
            null,
          message:
            error.message ??
            null,
        },
      );

      const message =
        error.message
          .toLowerCase()
          .includes(
            "permission",
          )
          ? requestedId
            ? "You do not have permission to update expenses."
            : "You do not have permission to create expenses."
          : error.message
                .toLowerCase()
                .includes(
                  "category",
                )
            ? "Select a valid expense category."
            : "Unable to save expense. Please try again.";

      return {
        ok: false,
        message,
      };
    }

    revalidatePath(
      "/expenses",
    );

    revalidatePath(
      `/expenses/${expenseId}`,
    );

    return {
      ok: true,
      id: expenseId,
      message: requestedId
        ? "Expense updated successfully"
        : "Expense added successfully",
    };
  } catch (error) {
    console.error(
      "Expense action failed",
      error,
    );

    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to save expense. Please try again.",
    };
  }
}

export async function deleteExpenseAction(
  id: string,
): Promise<ExpenseActionResult> {
  try {
    await requireExpenseContext(
      "delete",
    );

    const supabase =
      await createClient();

    const { error } =
      await supabase.rpc(
        "billnivo_delete_expense",
        {
          p_expense_id: id,
        },
      );

    if (error) {
      console.error(
        "Delete expense failed",
        {
          code:
            error.code ??
            null,
          message:
            error.message ??
            null,
        },
      );

      return {
        ok: false,
        message:
          "Unable to delete expense. Please try again.",
      };
    }

    revalidatePath(
      "/expenses",
    );

    revalidatePath(
      `/expenses/${id}`,
    );

    return {
      ok: true,
      id,
      message:
        "Expense deleted successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to delete expense.",
    };
  }
}

export async function createExpenseCategoryAction(
  nameValue: string,
): Promise<ExpenseActionResult> {
  try {
    // Category creation is a create operation.
    const ctx =
      await requireExpenseContext(
        "create",
      );

    const validation =
      validateCategoryName(
        nameValue,
      );

    if (
      validation.error ||
      !validation.name
    ) {
      return {
        ok: false,
        message:
          validation.error ??
          "Invalid category.",
      };
    }

    const supabase =
      await createClient();

    const { data, error } =
      await supabase
        .from(
          "expense_categories",
        )
        .insert({
          shop_id:
            ctx.shopId,
          name:
            validation.name,
          is_active: true,
        })
        .select("id")
        .single();

    if (error) {
      return {
        ok: false,
        message:
          error.code ===
          "23505"
            ? "This expense category already exists."
            : "Unable to add expense category.",
      };
    }

    revalidatePath(
      "/expenses",
    );

    return {
      ok: true,
      id: data.id,
      message:
        "Expense category added successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to add category.",
    };
  }
}
