import { NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { BILLNIVO_SHORTCUTS, shortcutText } from "@/lib/shortcuts";

export const dynamic = "force-dynamic";

export async function GET() {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595.28, 841.89]);
  const { height } = page.getSize();

  page.drawText("Billnivo Keyboard Shortcuts", { x: 46, y: height - 62, size: 20, font: bold, color: rgb(0.20, 0.12, 0.85) });
  page.drawText("Fast navigation and common actions", { x: 46, y: height - 82, size: 9, font: regular, color: rgb(0.35, 0.40, 0.50) });

  let y = height - 118;
  for (const item of BILLNIVO_SHORTCUTS) {
    if (y < 58) {
      page = pdf.addPage([595.28, 841.89]);
      y = page.getHeight() - 55;
    }
    drawRow(page, item.label, shortcutText(item.keys), y, regular, bold);
    y -= 30;
  }

  const bytes = await pdf.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="Billnivo-Keyboard-Shortcuts.pdf"',
      "Cache-Control": "no-store",
    },
  });
}

function drawRow(page: import("pdf-lib").PDFPage, label: string, keys: string, y: number, regular: import("pdf-lib").PDFFont, bold: import("pdf-lib").PDFFont) {
  page.drawRectangle({ x: 46, y: y - 8, width: 503, height: 25, color: rgb(0.965, 0.97, 0.985), borderColor: rgb(0.86, 0.88, 0.93), borderWidth: 0.6 });
  page.drawText(label, { x: 58, y, size: 9, font: regular, color: rgb(0.12, 0.16, 0.23) });
  const width = bold.widthOfTextAtSize(keys, 8);
  page.drawText(keys, { x: 535 - width, y, size: 8, font: bold, color: rgb(0.26, 0.18, 0.88) });
}
