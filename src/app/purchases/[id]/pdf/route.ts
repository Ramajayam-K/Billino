import {
  NextResponse,
} from "next/server";
import {
  PDFDocument,
  StandardFonts,
  rgb,
} from "pdf-lib";
import {
  getPurchaseById,
} from "@/services/supplier-purchases/queries";

interface PdfRouteProps {
  params: Promise<{
    id: string;
  }>;
}

function inr(value: string | number) {
  return `INR ${Number(value).toFixed(2)}`;
}

export async function GET(
  _request: Request,
  { params }: PdfRouteProps,
) {
  try {
    const { id } = await params;

    const purchase =
      await getPurchaseById(id);

    if (!purchase) {
      return NextResponse.json(
        {
          message:
            "Purchase not found.",
        },
        {
          status: 404,
        },
      );
    }

    const pdf =
      await PDFDocument.create();

    let page = pdf.addPage([
      595.28,
      841.89,
    ]);

    const regular =
      await pdf.embedFont(
        StandardFonts.Helvetica,
      );

    const bold =
      await pdf.embedFont(
        StandardFonts.HelveticaBold,
      );

    let y = 800;

    function text(
      value: string,
      x: number,
      size = 10,
      font = regular,
    ) {
      page.drawText(value, {
        x,
        y,
        size,
        font,
        color: rgb(
          0.12,
          0.16,
          0.22,
        ),
      });
    }

    function next(
      amount = 18,
    ) {
      y -= amount;

      if (y < 70) {
        page = pdf.addPage([
          595.28,
          841.89,
        ]);
        y = 800;
      }
    }

    text(
      "Billnivo Purchase",
      40,
      18,
      bold,
    );
    next(28);

    text(
      purchase.purchase_number,
      40,
      12,
      bold,
    );
    next();

    text(
      `Supplier: ${purchase.supplier.name}`,
      40,
    );
    next();

    text(
      `Purchase Date: ${purchase.purchase_date}`,
      40,
    );
    next();

    text(
      `Due Date: ${purchase.due_date ?? "-"}`,
      40,
    );
    next();

    text(
      `Supplier Invoice: ${purchase.supplier_invoice_number ?? "-"}`,
      40,
    );
    next(28);

    text(
      "Items",
      40,
      12,
      bold,
    );
    next(20);

    for (const item of purchase.items) {
      const line = [
        item.product_name,
        `Qty ${item.quantity}`,
        `Price ${inr(item.purchase_price)}`,
        `Total ${inr(item.line_total)}`,
      ].join(" | ");

      text(
        line.slice(0, 90),
        40,
        9,
      );
      next(16);
    }

    next(10);

    text(
      `Subtotal: ${inr(purchase.subtotal)}`,
      330,
      10,
      bold,
    );
    next();

    text(
      `Discount: ${inr(purchase.discount_amount)}`,
      330,
    );
    next();

    text(
      `Tax: ${inr(purchase.tax_amount)}`,
      330,
    );
    next();

    text(
      `Other Charges: ${inr(purchase.other_charges)}`,
      330,
    );
    next();

    text(
      `Grand Total: ${inr(purchase.total_amount)}`,
      330,
      11,
      bold,
    );
    next();

    text(
      `Paid: ${inr(purchase.paid_amount)}`,
      330,
    );
    next();

    text(
      `Balance Due: ${inr(purchase.due_amount)}`,
      330,
      10,
      bold,
    );

    const bytes =
      await pdf.save();

    return new NextResponse(
      Buffer.from(bytes),
      {
        headers: {
          "Content-Type":
            "application/pdf",
          "Content-Disposition": `attachment; filename="${purchase.purchase_number}.pdf"`,
        },
      },
    );
  } catch (error) {
    console.error(
      "Purchase PDF generation failed",
      error,
    );

    return NextResponse.json(
      {
        message:
          "Unable to generate purchase PDF.",
      },
      {
        status: 500,
      },
    );
  }
}
