import Decimal from "decimal.js";

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type DecimalValue = Decimal.Value;

export function decimal(value: DecimalValue | null | undefined) {
  if (value === null || value === undefined || value === "") {
    return new Decimal(0);
  }

  try {
    return new Decimal(value);
  } catch {
    return new Decimal(0);
  }
}

export function money(value: DecimalValue | null | undefined) {
  const amount = decimal(value).toDecimalPlaces(2);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount.toString()));
}

export function plainMoney(value: DecimalValue | null | undefined) {
  return decimal(value).toDecimalPlaces(2).toFixed(2);
}

export function quantity(value: DecimalValue | null | undefined) {
  return decimal(value).toDecimalPlaces(3).toFixed(3).replace(/\.?0+$/, "");
}

export function calculatePurchaseLine(input: {
  quantity: DecimalValue;
  purchasePrice: DecimalValue;
  discountAmount: DecimalValue;
  taxRate: DecimalValue;
}) {
  const qty = decimal(input.quantity);
  const price = decimal(input.purchasePrice);
  const discount = decimal(input.discountAmount);
  const taxRate = decimal(input.taxRate);

  const gross = qty.mul(price);
  const taxable = Decimal.max(gross.minus(discount), 0);
  const tax = taxable.mul(taxRate).div(100).toDecimalPlaces(2);
  const total = taxable.plus(tax).toDecimalPlaces(2);

  return {
    gross,
    taxable,
    discount,
    tax,
    total,
  };
}

export function calculatePurchaseTotals(
  items: Array<{
    quantity: DecimalValue;
    purchasePrice: DecimalValue;
    discountAmount: DecimalValue;
    taxRate: DecimalValue;
  }>,
  purchaseDiscount: DecimalValue,
  otherCharges: DecimalValue,
) {
  let subtotal = new Decimal(0);
  let itemDiscount = new Decimal(0);
  let tax = new Decimal(0);
  let linesTotal = new Decimal(0);

  for (const item of items) {
    const line = calculatePurchaseLine(item);

    subtotal = subtotal.plus(line.gross);
    itemDiscount = itemDiscount.plus(line.discount);
    tax = tax.plus(line.tax);
    linesTotal = linesTotal.plus(line.total);
  }

  const headerDiscount = decimal(purchaseDiscount);
  const charges = decimal(otherCharges);

  const grandTotal = Decimal.max(
    linesTotal.minus(headerDiscount).plus(charges),
    0,
  ).toDecimalPlaces(2);

  return {
    subtotal: subtotal.toDecimalPlaces(2),
    itemDiscount: itemDiscount.toDecimalPlaces(2),
    tax: tax.toDecimalPlaces(2),
    purchaseDiscount: headerDiscount.toDecimalPlaces(2),
    otherCharges: charges.toDecimalPlaces(2),
    grandTotal,
  };
}