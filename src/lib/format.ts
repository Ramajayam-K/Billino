export function formatMoney(value: number | string | null | undefined) {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatNumber(
  value: number | string | null | undefined,
  maximumFractionDigits = 2,
) {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatDate(
  value: string | Date | null | undefined,
) {
  if (!value) return "—";

  const date = value instanceof Date
    ? value
    : new Date(value.includes("T") ? value : `${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
  }).format(date);
}
