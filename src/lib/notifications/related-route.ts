import type { NotificationRecord } from "@/types/notification";

export function notificationRelatedHref(
  notification: Pick<
    NotificationRecord,
    "related_module" | "related_record_id"
  >,
): string | null {
  const id = notification.related_record_id;
  const module = notification.related_module?.toLowerCase();

  if (!id || !module) return null;

  switch (module) {
    case "product":
    case "products":
      return `/products/${encodeURIComponent(id)}`;

    case "purchase":
    case "purchases":
      return `/purchases/${encodeURIComponent(id)}`;

    case "invoice":
    case "invoices":
      return `/invoices/${encodeURIComponent(id)}`;

    case "supplier":
    case "suppliers":
      return `/suppliers/${encodeURIComponent(id)}`;

    case "customer":
    case "customers":
      return `/customers/${encodeURIComponent(id)}`;

    case "expense":
    case "expenses":
      return `/expenses/${encodeURIComponent(id)}`;

    case "branch":
    case "branches":
      return `/branches/${encodeURIComponent(id)}`;

    case "user":
    case "users":
      return `/users/${encodeURIComponent(id)}`;

    case "payment":
    case "payments":
      return `/payments/receipt/${encodeURIComponent(id)}`;

    default:
      return null;
  }
}

export function notificationActionLabel(
  notification: Pick<NotificationRecord, "related_module">,
) {
  const module = notification.related_module?.toLowerCase();

  switch (module) {
    case "product":
    case "products":
      return "View Product";
    case "purchase":
    case "purchases":
      return "View Purchase";
    case "invoice":
    case "invoices":
      return "View Invoice";
    case "supplier":
    case "suppliers":
      return "View Supplier";
    case "customer":
    case "customers":
      return "View Customer";
    case "expense":
    case "expenses":
      return "View Expense";
    case "branch":
    case "branches":
      return "View Branch";
    case "user":
    case "users":
      return "View User";
    case "payment":
    case "payments":
      return "View Payment";
    default:
      return "View Details";
  }
}
