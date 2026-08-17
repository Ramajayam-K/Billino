# Billnivo — Expense Permission Runtime Fix

## Root cause found

The current Expense module is still using a hard-coded **role allow-list**:

```ts
read: ["owner", "admin", "manager", "accountant"]
```

That conflicts with the newer Billnivo permission model in:

```text
shop_user_permissions
permission_key = "expenses"
enabled
can_view
can_create
can_update
can_delete
```

So a user can correctly have `expenses.enabled = true` and `expenses.can_view = true`, but the Expense page still throws:

```text
You do not have permission to perform this action.
```

because their role is not in the old hard-coded role array.

The correct fix is to make Expense Management use the same module/action permission architecture as Sidebar navigation and the newer modules.

---

# FILES TO CREATE / UPDATE

- UPDATE FILE: `src/services/expenses/auth.ts`
- UPDATE FILE: `src/services/expenses/queries.ts`
- UPDATE FILE: `src/services/expenses/mutations.ts`
- UPDATE FILE: `src/app/expenses/[id]/receipt/route.ts`

No database migration is required for this fix if the `expenses` rows already exist in `shop_user_permissions`.

==================================================
UPDATE FILE: src/services/expenses/auth.ts
==================================================

File: src/services/expenses/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  ExpenseShopContext,
  ExpenseShopRole,
} from "@/types/expense";

export type ExpensePermission =
  | "view"
  | "create"
  | "update"
  | "delete";

interface ExpensePermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_create: boolean | null;
  can_update: boolean | null;
  can_delete: boolean | null;
}

function hasExpensePermission(
  role: ExpenseShopRole,
  rows: ExpensePermissionRow[],
  action: ExpensePermission,
) {
  // Owner/Admin keep full access.
  if (role === "owner" || role === "admin") {
    return true;
  }

  const permission = rows.find(
    (row) => row.permission_key === "expenses",
  );

  if (!permission?.enabled) {
    return false;
  }

  if (action === "view") {
    return Boolean(permission.can_view);
  }

  if (action === "create") {
    return Boolean(permission.can_create);
  }

  if (action === "update") {
    return Boolean(permission.can_update);
  }

  return Boolean(permission.can_delete);
}

export async function requireExpenseContext(
  permission: ExpensePermission = "view",
): Promise<ExpenseShopContext> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select(
      "shop_id,branch_id,role,is_active,deleted_at,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Expense membership lookup failed", {
      code: error.code ?? null,
      message: error.message ?? null,
      details: error.details ?? null,
      hint: error.hint ?? null,
    });

    throw new Error(
      "Unable to verify your Billnivo account. Please try again.",
    );
  }

  if (!membership?.shop_id) {
    throw new Error(
      "No active shop is assigned to this account.",
    );
  }

  const role = membership.role as ExpenseShopRole;

  const permissionRows = (
    membership.shop_user_permissions ?? []
  ) as ExpensePermissionRow[];

  if (
    !hasExpensePermission(
      role,
      permissionRows,
      permission,
    )
  ) {
    throw new Error(
      permission === "view"
        ? "You do not have access to Expense Management."
        : "You do not have permission to perform this expense action.",
    );
  }

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id,
    role,
  };
}
```

==================================================
UPDATE FILE: src/services/expenses/queries.ts
==================================================

File: src/services/expenses/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { requireExpenseContext } from "@/services/expenses/auth";
import type {
  ExpenseCategory,
  ExpenseDetail,
  ExpenseListFilters,
  ExpenseListItem,
  ExpenseListResult,
  ExpenseStats,
} from "@/types/expense";

function periodDates(
  filters: ExpenseListFilters,
) {
  const now = new Date();

  const local = new Date(
    now.getTime() -
      now.getTimezoneOffset() * 60000,
  );

  const today = local
    .toISOString()
    .slice(0, 10);

  if (filters.period === "today") {
    return {
      from: today,
      to: today,
    };
  }

  if (
    filters.period === "month" ||
    (!filters.dateFrom &&
      !filters.dateTo &&
      !filters.period)
  ) {
    return {
      from: `${today.slice(0, 7)}-01`,
      to: today,
    };
  }

  return {
    from: filters.dateFrom,
    to: filters.dateTo,
  };
}

function safeSearch(value: string) {
  return value
    .replace(/[,%()]/g, " ")
    .trim();
}

export async function getExpenseCategories():
  Promise<ExpenseCategory[]> {
  const ctx =
    await requireExpenseContext("view");

  const supabase =
    await createClient();

  const { data, error } =
    await supabase
      .from("expense_categories")
      .select("id,name,is_active")
      .eq("shop_id", ctx.shopId)
      .eq("is_active", true)
      .order("name");

  if (error) {
    console.error(
      "Expense categories failed",
      {
        code: error.code ?? null,
        message: error.message ?? null,
      },
    );

    throw new Error(
      "Unable to load expense categories.",
    );
  }

  return data ?? [];
}

export async function getExpenseList(
  filters: ExpenseListFilters = {},
): Promise<ExpenseListResult> {
  const ctx =
    await requireExpenseContext("view");

  const supabase =
    await createClient();

  const pageSize = Math.min(
    Math.max(
      Number(filters.pageSize ?? 10),
      5,
    ),
    100,
  );

  const page = Math.max(
    Number(filters.page ?? 1),
    1,
  );

  const fromIndex =
    (page - 1) * pageSize;

  const { from, to } =
    periodDates(filters);

  let query = supabase
    .from("expenses")
    .select(
      "id,title,amount,expense_date,payment_method,reference_number,notes,receipt_url,created_by,created_at,updated_at,category_id,expense_categories(name)",
      { count: "exact" },
    )
    .eq("shop_id", ctx.shopId)
    .is("deleted_at", null);

  if (ctx.branchId) {
    query = query.eq(
      "branch_id",
      ctx.branchId,
    );
  }

  if (filters.categoryId) {
    query = query.eq(
      "category_id",
      filters.categoryId,
    );
  }

  if (
    filters.paymentMethod &&
    filters.paymentMethod !== "all"
  ) {
    query = query.eq(
      "payment_method",
      filters.paymentMethod,
    );
  }

  if (from) {
    query = query.gte(
      "expense_date",
      from,
    );
  }

  if (to) {
    query = query.lte(
      "expense_date",
      to,
    );
  }

  if (filters.query?.trim()) {
    const q =
      safeSearch(filters.query);

    query = query.or(
      `title.ilike.%${q}%,reference_number.ilike.%${q}%,notes.ilike.%${q}%`,
    );
  }

  const {
    data,
    count,
    error,
  } = await query
    .order("expense_date", {
      ascending: false,
    })
    .order("created_at", {
      ascending: false,
    })
    .range(
      fromIndex,
      fromIndex +
        pageSize -
        1,
    );

  if (error) {
    console.error(
      "Expense list failed",
      {
        code: error.code ?? null,
        message: error.message ?? null,
      },
    );

    throw new Error(
      "Unable to load expenses.",
    );
  }

  const userIds = [
    ...new Set(
      (data ?? [])
        .map(
          (row) =>
            row.created_by,
        )
        .filter(Boolean),
    ),
  ] as string[];

  const names =
    new Map<string, string>();

  if (userIds.length) {
    const { data: users } =
      await supabase
        .from("shop_users")
        .select(
          "user_id,full_name",
        )
        .eq(
          "shop_id",
          ctx.shopId,
        )
        .in(
          "user_id",
          userIds,
        );

    for (const user of
      users ?? []) {
      names.set(
        user.user_id,
        user.full_name,
      );
    }
  }

  const expenses:
    ExpenseListItem[] = (
    data ?? []
  ).map((row) => {
    const relation =
      row.expense_categories as unknown as
        | { name: string }
        | { name: string }[]
        | null;

    const categoryName =
      Array.isArray(relation)
        ? relation[0]?.name ??
          null
        : relation?.name ??
          null;

    return {
      id: row.id,
      title: row.title,
      amount: String(
        row.amount,
      ),
      expense_date:
        row.expense_date,
      payment_method:
        row.payment_method,
      reference_number:
        row.reference_number,
      notes: row.notes,
      receipt_url:
        row.receipt_url,
      created_by:
        row.created_by,
      created_at:
        row.created_at,
      updated_at:
        row.updated_at,
      category_id:
        row.category_id,
      category_name:
        categoryName,
      created_by_name:
        row.created_by
          ? names.get(
              row.created_by,
            ) ?? null
          : null,
    };
  });

  const total =
    count ?? 0;

  return {
    expenses,
    count: total,
    page,
    pageSize,
    totalPages: Math.max(
      1,
      Math.ceil(
        total / pageSize,
      ),
    ),
  };
}

export async function getExpenseStats(
  filters: ExpenseListFilters = {},
): Promise<ExpenseStats> {
  const ctx =
    await requireExpenseContext("view");

  const supabase =
    await createClient();

  const { from, to } =
    periodDates(filters);

  const { data, error } =
    await supabase.rpc(
      "billnivo_expense_stats",
      {
        p_shop_id:
          ctx.shopId,
        p_branch_id:
          ctx.branchId,
        p_from:
          from ?? null,
        p_to:
          to ?? null,
      },
    );

  if (error) {
    console.error(
      "Expense stats failed",
      {
        code: error.code ?? null,
        message: error.message ?? null,
      },
    );

    throw new Error(
      "Unable to load expense totals.",
    );
  }

  const value = (
    Array.isArray(data)
      ? data[0]
      : data
  ) as ExpenseStats | null;

  return (
    value ?? {
      today_total: "0",
      today_count: 0,
      month_total: "0",
      month_count: 0,
      period_total: "0",
      period_count: 0,
      largest_category_name:
        null,
      largest_category_amount:
        "0",
      largest_category_percentage:
        0,
      breakdown: [],
    }
  );
}

export async function getExpenseDetail(
  id: string,
): Promise<ExpenseDetail | null> {
  const ctx =
    await requireExpenseContext("view");

  const supabase =
    await createClient();

  let query = supabase
    .from("expenses")
    .select(
      "id,shop_id,branch_id,title,amount,expense_date,payment_method,reference_number,notes,receipt_url,created_by,created_at,updated_at,category_id,expense_categories(name)",
    )
    .eq("id", id)
    .eq(
      "shop_id",
      ctx.shopId,
    )
    .is("deleted_at", null);

  if (ctx.branchId) {
    query = query.eq(
      "branch_id",
      ctx.branchId,
    );
  }

  const { data, error } =
    await query.maybeSingle();

  if (error) {
    throw new Error(
      "Unable to load this expense.",
    );
  }

  if (!data) {
    return null;
  }

  const { data: activityRows } =
    await supabase
      .from("expense_activity")
      .select(
        "id,action,actor_user_id,created_at,metadata",
      )
      .eq(
        "expense_id",
        id,
      )
      .eq(
        "shop_id",
        ctx.shopId,
      )
      .order("created_at", {
        ascending: false,
      });

  const actorIds = [
    ...new Set(
      (activityRows ?? [])
        .map(
          (row) =>
            row.actor_user_id,
        )
        .filter(Boolean),
    ),
  ] as string[];

  const actorNames =
    new Map<string, string>();

  if (actorIds.length) {
    const { data: actors } =
      await supabase
        .from("shop_users")
        .select(
          "user_id,full_name",
        )
        .eq(
          "shop_id",
          ctx.shopId,
        )
        .in(
          "user_id",
          actorIds,
        );

    for (const actor of
      actors ?? []) {
      actorNames.set(
        actor.user_id,
        actor.full_name,
      );
    }
  }

  let createdByName:
    string | null = null;

  if (data.created_by) {
    const {
      data: creator,
    } = await supabase
      .from("shop_users")
      .select("full_name")
      .eq(
        "shop_id",
        ctx.shopId,
      )
      .eq(
        "user_id",
        data.created_by,
      )
      .maybeSingle();

    createdByName =
      creator?.full_name ??
      null;
  }

  const relation =
    data.expense_categories as unknown as
      | { name: string }
      | { name: string }[]
      | null;

  const categoryName =
    Array.isArray(relation)
      ? relation[0]?.name ??
        null
      : relation?.name ??
        null;

  return {
    id: data.id,
    shop_id:
      data.shop_id,
    branch_id:
      data.branch_id,
    title: data.title,
    amount: String(
      data.amount,
    ),
    expense_date:
      data.expense_date,
    payment_method:
      data.payment_method,
    reference_number:
      data.reference_number,
    notes: data.notes,
    receipt_url:
      data.receipt_url,
    created_by:
      data.created_by,
    created_at:
      data.created_at,
    updated_at:
      data.updated_at,
    category_id:
      data.category_id,
    category_name:
      categoryName,
    created_by_name:
      createdByName,
    activity: (
      activityRows ?? []
    ).map((row) => ({
      id: row.id,
      action: row.action,
      actor_name:
        row.actor_user_id
          ? actorNames.get(
              row.actor_user_id,
            ) ?? null
          : null,
      created_at:
        row.created_at,
      metadata:
        (row.metadata ??
          {}) as Record<
          string,
          unknown
        >,
    })),
  };
}
```

==================================================
UPDATE FILE: src/services/expenses/mutations.ts
==================================================

File: src/services/expenses/mutations.ts

```ts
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
```

==================================================
UPDATE FILE: src/app/expenses/[id]/receipt/route.ts
==================================================

File: src/app/expenses/[id]/receipt/route.ts

```ts
import {
  NextResponse,
} from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireExpenseContext } from "@/services/expenses/auth";

export async function GET(
  _request: Request,
  {
    params,
  }: {
    params: Promise<{
      id: string;
    }>;
  },
) {
  try {
    const { id } =
      await params;

    const ctx =
      await requireExpenseContext(
        "view",
      );

    const supabase =
      await createClient();

    let query = supabase
      .from("expenses")
      .select(
        "receipt_url,branch_id",
      )
      .eq("id", id)
      .eq(
        "shop_id",
        ctx.shopId,
      )
      .is(
        "deleted_at",
        null,
      );

    if (ctx.branchId) {
      query = query.eq(
        "branch_id",
        ctx.branchId,
      );
    }

    const { data, error } =
      await query.maybeSingle();

    if (error) {
      return new NextResponse(
        "Unable to open receipt.",
        {
          status: 500,
        },
      );
    }

    if (
      !data?.receipt_url
    ) {
      return new NextResponse(
        "Receipt not found.",
        {
          status: 404,
        },
      );
    }

    const {
      data: signed,
      error: signedError,
    } =
      await supabase.storage
        .from(
          "expense-receipts",
        )
        .createSignedUrl(
          data.receipt_url,
          60,
        );

    if (
      signedError ||
      !signed?.signedUrl
    ) {
      return new NextResponse(
        "Unable to open receipt.",
        {
          status: 500,
        },
      );
    }

    return NextResponse.redirect(
      signed.signedUrl,
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to open receipt.";

    const denied =
      message
        .toLowerCase()
        .includes(
          "permission",
        ) ||
      message
        .toLowerCase()
        .includes(
          "access",
        );

    return new NextResponse(
      denied
        ? "You do not have permission to view this receipt."
        : "Unable to open receipt.",
      {
        status:
          denied
            ? 403
            : 500,
      },
    );
  }
}
```

# Important database check

Run this SQL in Supabase to confirm the affected user's Expense permission row exists:

```sql
select
  su.id as shop_user_id,
  su.full_name,
  su.role,
  p.permission_key,
  p.enabled,
  p.can_view,
  p.can_create,
  p.can_update,
  p.can_delete
from public.shop_users su
left join public.shop_user_permissions p
  on p.shop_user_id = su.id
 and p.permission_key = 'expenses'
where su.is_active = true
order by su.full_name;
```

For a user who should see Expenses, the important values are:

```text
permission_key = expenses
enabled        = true
can_view       = true
```

For Create:

```text
can_create = true
```

For Edit:

```text
can_update = true
```

For Delete:

```text
can_delete = true
```

# Why this fixes your current error

Before:

```text
Expense page
↓
requireExpenseContext("read")
↓
hard-coded role list
↓
cashier/inventory/other allowed permission user rejected
↓
Runtime Error
```

After:

```text
Expense page
↓
requireExpenseContext("view")
↓
shop_user_permissions
↓
expenses.enabled + expenses.can_view
↓
allowed
```

Owner/Admin still receive full Expense access.

Other users receive exactly the actions configured in the User Permission matrix.
