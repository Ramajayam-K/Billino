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
