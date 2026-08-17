export type NotificationCategory =
  | "inventory"
  | "sales"
  | "purchases"
  | "payments"
  | "expenses"
  | "users"
  | "branches"
  | "system";

export type NotificationPriority =
  | "low"
  | "normal"
  | "high"
  | "critical";

export type NotificationStatusFilter =
  | "all"
  | "unread"
  | "read";

export type NotificationDateFilter =
  | "all"
  | "today"
  | "7days"
  | "30days";

export interface NotificationRecord {
  id: string;
  shop_id: string;
  shop_user_id: string;
  branch_id: string | null;
  branch_name: string | null;
  category: NotificationCategory;
  notification_type: string;
  priority: NotificationPriority;
  title: string;
  message: string;
  related_module: string | null;
  related_record_id: string | null;
  metadata: Record<string, unknown>;
  is_read: boolean;
  read_at: string | null;
  dismissed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationStats {
  all: number;
  unread: number;
  important: number;
  today: number;
}

export interface NotificationFilters {
  query?: string;
  category?: NotificationCategory | "all";
  priority?: NotificationPriority | "all";
  status?: NotificationStatusFilter;
  date?: NotificationDateFilter;
  branchId?: string | null;
  page?: number;
  pageSize?: number;
}

export interface NotificationListResult {
  notifications: NotificationRecord[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface NotificationBranchOption {
  id: string;
  name: string;
}

export interface NotificationPreference {
  category: NotificationCategory;
  in_app_enabled: boolean;
}

export interface NotificationActionResult {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string>;
}

export interface NotificationBootstrap {
  shopUserId: string;
  shopId: string;
}
