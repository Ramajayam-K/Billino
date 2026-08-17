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
