import type { PosCartItem } from "@/types/pos";

export function toMinor(value: string | number | null | undefined) {
  const text = String(value ?? "0").trim();
  if (!/^\d+(?:\.\d+)?$/.test(text)) return 0;
  const [whole, fraction = ""] = text.split(".");
  const padded = `${fraction}00`.slice(0, 2);
  return Number(whole) * 100 + Number(padded);
}

export function minorToMoney(minor: number) {
  return (minor / 100).toFixed(2);
}

export function formatMoney(value: string | number | null | undefined) {
  const amount = typeof value === "number" ? value : Number(value ?? 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function calculateCart(items: PosCartItem[], invoiceDiscount: string) {
  let subtotal = 0;
  let itemDiscount = 0;
  let tax = 0;

  const lines = items.map((item) => {
    const quantityMilli = Math.round(Number(item.quantity || 0) * 1000);
    const priceMinor = toMinor(item.unitPrice);
    const grossMinor = Math.round((quantityMilli * priceMinor) / 1000);
    const discountBasisPoints = Math.round(Number(item.discountPercent || 0) * 100);
    const discountMinor = Math.round((grossMinor * discountBasisPoints) / 10000);
    const taxableMinor = Math.max(0, grossMinor - discountMinor);
    const taxBasisPoints = Math.round(Number(item.taxRate || 0) * 100);
    const taxMinor = Math.round((taxableMinor * taxBasisPoints) / 10000);
    const totalMinor = taxableMinor + taxMinor;

    subtotal += grossMinor;
    itemDiscount += discountMinor;
    tax += taxMinor;

    return { grossMinor, discountMinor, taxMinor, totalMinor };
  });

  const invoiceDiscountMinor = Math.max(0, toMinor(invoiceDiscount));
  const beforeRound = Math.max(0, subtotal - itemDiscount + tax - invoiceDiscountMinor);
  const roundedRupees = Math.round(beforeRound / 100);
  const grandTotal = roundedRupees * 100;
  const roundOff = grandTotal - beforeRound;

  return {
    lines,
    subtotal,
    itemDiscount,
    invoiceDiscount: invoiceDiscountMinor,
    tax,
    roundOff,
    grandTotal,
  };
}
