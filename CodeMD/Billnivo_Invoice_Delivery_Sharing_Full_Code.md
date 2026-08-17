# Billnivo — Invoice Delivery & Sharing — Full Next.js + Supabase Implementation
## 1. Analyze the uploaded UI

The reference contains four high-fidelity states: light invoice details, light print + WhatsApp dialogs, dark invoice detail + print progress, and dark WhatsApp delivery success/failure/invalid-mobile states. The implementation below keeps the existing Billnivo sidebar/header/theme and recreates the two-column invoice detail, invoice summary/payment cards, print-format selector, WhatsApp delivery drawer/modal, delivery history and responsive mobile behavior.
## 2. Identify the module and features

**Module:** Invoice Delivery & Sharing. Implemented features include invoice list/search/filter/pagination, invoice detail/preview, customer/shop/product/payment data, print preview, A4/A5/80mm/58mm printing, PDF generation/download, secure invoice links, WhatsApp Business sending with link/PDF options, re-send through the same action, sent history, validation, loading/empty/error states, and light/dark responsiveness.
## 3. Existing Supabase tables required

`shop_users`, `shops`, `branches`, `customers`, `invoices`, `invoice_items`, `payments`, and `invoice_deliveries`. No duplicate invoice, PDF, or delivery-history table is created.
## 4. Database relationships used

`auth.users → shop_users → shop_id`; `invoices.shop_id → shops`; `invoices.branch_id → branches`; `invoices.customer_id → customers`; `invoice_items.invoice_id → invoices`; `payments.invoice_id/customer_id → invoices/customers`; `invoice_deliveries.invoice_id → invoices`. Every authenticated query is restricted to the resolved shop.
## 5. Complete file/folder structure

```text
src/
├── app/
│   ├── invoices/
│   │   ├── page.tsx
│   │   ├── loading.tsx
│   │   ├── error.tsx
│   │   └── [id]/
│   │       ├── page.tsx
│   │       ├── loading.tsx
│   │       ├── print/page.tsx
│   │       └── pdf/route.ts
│   └── invoice-share/[id]/
│       ├── page.tsx
│       └── pdf/route.ts
├── components/invoices/
│   ├── invoice-ui.tsx
│   ├── invoice-filters.tsx
│   ├── invoice-pagination.tsx
│   ├── invoice-table.tsx
│   ├── invoice-preview.tsx
│   ├── delivery-history.tsx
│   ├── print-dialog.tsx
│   ├── print-trigger.tsx
│   ├── whatsapp-dialog.tsx
│   └── invoice-actions.tsx
├── services/invoices/
│   ├── auth.ts
│   ├── queries.ts
│   └── mutations.ts
├── lib/invoices/
│   ├── share-token.ts
│   └── pdf.ts
├── types/invoice-delivery.ts
└── validations/invoice-delivery.ts

supabase/migrations/20260811_invoice_delivery_sharing.sql
```
## 6. Required npm packages

No new package is required. The implementation uses packages already present in Billnivo: Next.js, React, TypeScript, Tailwind CSS, `@supabase/supabase-js`, `@supabase/ssr`, `lucide-react`, and the existing `decimal.js` money utilities.
## 7. Installation commands

No new installation command is required.
## 8. Environment variables

Existing Supabase variables remain unchanged. Secure public links require the public application origin, while real WhatsApp delivery requires server-only WhatsApp Business Cloud API credentials. Never prefix WhatsApp secrets with `NEXT_PUBLIC_`.

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
NEXT_PUBLIC_APP_URL=https://your-billnivo-domain.example
WHATSAPP_ACCESS_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_GRAPH_API_VERSION=...
```

If the three WhatsApp variables are not configured, the rest of Invoice Delivery works, but the WhatsApp action returns a user-friendly configuration error instead of faking success.
## 9. Complete code file-by-file

### NEW FILE: `src/types/invoice-delivery.ts`

Shared TypeScript types for invoice lists, details, print formats, delivery history and WhatsApp actions.

File: src/types/invoice-delivery.ts

```ts
export type InvoicePaymentStatus = "paid" | "partial" | "unpaid" | "refunded";
export type InvoiceStatus = "draft" | "held" | "completed" | "cancelled";
export type InvoiceDeliveryStatus = "pending" | "processing" | "sent" | "delivered" | "failed";
export type InvoiceDeliveryType = "whatsapp" | "sms" | "email" | "print" | "pdf";
export type PrintFormat = "a4" | "a5" | "80mm" | "58mm";

export type ShopRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";

export interface InvoiceShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
}

export interface InvoiceListFilters {
  query?: string;
  paymentStatus?: InvoicePaymentStatus | "all";
  status?: InvoiceStatus | "all";
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

export interface InvoiceListItem {
  id: string;
  invoice_number: string;
  invoice_date: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_mobile: string | null;
  total_amount: string;
  paid_amount: string;
  due_amount: string;
  payment_status: InvoicePaymentStatus;
  status: InvoiceStatus;
  item_count: number;
  delivery_count: number;
  last_delivery_status: InvoiceDeliveryStatus | null;
  total_count: number;
}

export interface InvoiceListResult {
  invoices: InvoiceListItem[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface InvoiceItemDetail {
  id: string;
  product_id: string | null;
  product_name: string;
  sku: string | null;
  quantity: string;
  cost_price: string;
  selling_price: string;
  discount_amount: string;
  tax_rate: string;
  tax_amount: string;
  line_total: string;
}

export interface InvoicePaymentDetail {
  id: string;
  payment_number: string | null;
  payment_method: "cash" | "upi" | "card" | "bank" | "credit" | "wallet";
  amount: string;
  reference_number: string | null;
  status: "pending" | "completed" | "failed" | "refunded";
  payment_date: string;
}

export interface InvoiceDeliveryDetail {
  id: string;
  delivery_type: InvoiceDeliveryType;
  recipient: string | null;
  message: string | null;
  status: InvoiceDeliveryStatus;
  provider_message_id: string | null;
  error_message: string | null;
  sent_at: string | null;
  created_at: string;
  document_included?: boolean;
  link_included?: boolean;
}

export interface InvoiceDetail {
  id: string;
  shop_id: string;
  branch_id: string | null;
  customer_id: string | null;
  invoice_number: string;
  invoice_date: string;
  subtotal: string;
  item_discount: string;
  invoice_discount: string;
  tax_amount: string;
  round_off: string;
  total_amount: string;
  paid_amount: string;
  due_amount: string;
  payment_status: InvoicePaymentStatus;
  status: InvoiceStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  shop: {
    name: string;
    owner_name: string | null;
    mobile: string | null;
    email: string | null;
    gst_number: string | null;
    tax_number: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    postal_code: string | null;
    currency: string | null;
    logo_url: string | null;
  };
  branch: {
    name: string;
    code: string | null;
    mobile: string | null;
    email: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    postal_code: string | null;
  } | null;
  customer: {
    name: string;
    mobile: string | null;
    email: string | null;
    gst_number: string | null;
    tax_number: string | null;
    address: string | null;
  } | null;
  cashier: { full_name: string } | null;
  items: InvoiceItemDetail[];
  payments: InvoicePaymentDetail[];
  deliveries: InvoiceDeliveryDetail[];
}

export interface SharedInvoicePayload {
  invoice: InvoiceDetail;
  expiresAt: string;
}

export interface WhatsAppInvoiceInput {
  invoiceId: string;
  mobile: string;
  message: string;
  sendLink: boolean;
  attachPdf: boolean;
}

export type InvoiceActionResult =
  | { ok: true; message: string; url?: string; deliveryId?: string }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };

```

### NEW FILE: `src/validations/invoice-delivery.ts`

Reusable validation for WhatsApp mobile numbers, messages and print formats.

File: src/validations/invoice-delivery.ts

```ts
import type { PrintFormat, WhatsAppInvoiceInput } from "@/types/invoice-delivery";

export function normalizeWhatsAppMobile(value: string) {
  const raw = value.trim().replace(/[\s()-]/g, "");
  if (!raw) return null;
  if (raw.startsWith("+")) {
    const digits = raw.slice(1);
    return /^\d{10,15}$/.test(digits) ? `+${digits}` : null;
  }
  if (/^\d{10}$/.test(raw)) return `+91${raw}`;
  if (/^\d{11,15}$/.test(raw)) return `+${raw}`;
  return null;
}

export function validateWhatsAppInvoice(input: WhatsAppInvoiceInput) {
  const errors: Record<string, string> = {};
  const invoiceId = input.invoiceId?.trim();
  const mobile = normalizeWhatsAppMobile(input.mobile ?? "");
  const message = (input.message ?? "").trim();

  if (!invoiceId) errors.invoiceId = "Invoice is required.";
  if (!mobile) errors.mobile = "Enter a valid mobile number with country code.";
  if (!message) errors.message = "Message is required.";
  if (message.length > 1000) errors.message = "Message must be 1000 characters or less.";
  if (!input.sendLink && !input.attachPdf) errors.delivery = "Select invoice link or PDF attachment.";

  if (Object.keys(errors).length) return { data: null, errors };
  return {
    data: {
      invoiceId,
      mobile: mobile!,
      message,
      sendLink: Boolean(input.sendLink),
      attachPdf: Boolean(input.attachPdf),
    },
    errors: {},
  };
}

export function isPrintFormat(value: string | null | undefined): value is PrintFormat {
  return value === "a4" || value === "a5" || value === "80mm" || value === "58mm";
}

```

### NEW FILE: `src/services/invoices/auth.ts`

Server-only authentication, shop resolution and invoice-delivery permissions.

File: src/services/invoices/auth.ts

```ts
import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { InvoiceShopContext, ShopRole } from "@/types/invoice-delivery";

export type InvoicePermission = "read" | "deliver";

const permissions: Record<InvoicePermission, ShopRole[]> = {
  read: ["owner", "admin", "manager", "cashier", "accountant"],
  deliver: ["owner", "admin", "manager", "cashier", "accountant"],
};

export async function requireInvoiceContext(permission: InvoicePermission = "read"): Promise<InvoiceShopContext> {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Invoice membership lookup failed", error);
    throw new Error("Unable to verify your Billnivo account.");
  }
  if (!membership) throw new Error("No active shop is assigned to this account.");

  const role = membership.role as ShopRole;
  if (!permissions[permission].includes(role)) {
    throw new Error("You do not have permission to perform this action.");
  }

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id,
    role,
  };
}

```

### NEW FILE: `src/services/invoices/queries.ts`

Shop-scoped invoice list/detail reads and secure public-share lookup.

File: src/services/invoices/queries.ts

```ts
import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireInvoiceContext } from "@/services/invoices/auth";
import type {
  InvoiceDetail,
  InvoiceListFilters,
  InvoiceListItem,
  InvoiceListResult,
  SharedInvoicePayload,
} from "@/types/invoice-delivery";

function clean(value?: string) {
  return (value ?? "").replace(/[%,]/g, " ").trim();
}

export async function getInvoiceList(filters: InvoiceListFilters): Promise<InvoiceListResult> {
  const { shopId } = await requireInvoiceContext("read");
  const supabase = await createClient();
  const page = Math.max(1, Number(filters.page ?? 1));
  const pageSize = Math.min(100, Math.max(10, Number(filters.pageSize ?? 20)));

  const { data, error } = await supabase.rpc("billnivo_invoice_delivery_list", {
    p_shop_id: shopId,
    p_search: clean(filters.query) || null,
    p_payment_status: filters.paymentStatus ?? "all",
    p_status: filters.status ?? "all",
    p_date_from: filters.dateFrom || null,
    p_date_to: filters.dateTo || null,
    p_offset: (page - 1) * pageSize,
    p_limit: pageSize,
  });

  if (error) {
    console.error("Invoice list load failed", error);
    throw new Error("Unable to load invoices.");
  }

  const invoices = (data ?? []) as InvoiceListItem[];
  const count = Number(invoices[0]?.total_count ?? 0);
  return {
    invoices,
    count,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(count / pageSize)),
  };
}

export async function getInvoiceDetail(invoiceId: string): Promise<InvoiceDetail | null> {
  const { shopId } = await requireInvoiceContext("read");
  const supabase = await createClient();

  const { data: invoice, error } = await supabase
    .from("invoices")
    .select(`
      id,shop_id,branch_id,customer_id,invoice_number,invoice_date,subtotal,item_discount,invoice_discount,
      tax_amount,round_off,total_amount,paid_amount,due_amount,payment_status,status,notes,created_by,created_at,updated_at,
      customer:customers(name,mobile,email,gst_number,tax_number,address),
      branch:branches(name,code,mobile,email,address,city,state,postal_code),
      items:invoice_items(id,product_id,product_name,sku,quantity,cost_price,selling_price,discount_amount,tax_rate,tax_amount,line_total),
      payments(id,payment_number,payment_method,amount,reference_number,status,payment_date),
      deliveries:invoice_deliveries(id,delivery_type,recipient,message,status,provider_message_id,error_message,sent_at,created_at,document_included,link_included)
    `)
    .eq("shop_id", shopId)
    .eq("id", invoiceId)
    .maybeSingle();

  if (error) {
    console.error("Invoice detail load failed", error);
    throw new Error("Unable to load invoice details.");
  }
  if (!invoice) return null;

  const [{ data: shop, error: shopError }, { data: cashier, error: cashierError }] = await Promise.all([
    supabase
      .from("shops")
      .select("name,owner_name,mobile,email,gst_number,tax_number,address,city,state,country,postal_code,currency,logo_url")
      .eq("id", shopId)
      .single(),
    invoice.created_by
      ? supabase
          .from("shop_users")
          .select("full_name")
          .eq("shop_id", shopId)
          .eq("user_id", invoice.created_by)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (shopError || !shop) {
    console.error("Invoice shop load failed", shopError);
    throw new Error("Unable to load shop details.");
  }
  if (cashierError) console.error("Invoice cashier lookup failed", cashierError);

  const normalized = {
    ...invoice,
    shop,
    cashier: cashier ?? null,
    items: [...(invoice.items ?? [])].sort((a, b) => a.product_name.localeCompare(b.product_name)),
    payments: [...(invoice.payments ?? [])].sort((a, b) => new Date(a.payment_date).getTime() - new Date(b.payment_date).getTime()),
    deliveries: [...(invoice.deliveries ?? [])].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
  };

  return normalized as unknown as InvoiceDetail;
}

export async function getSharedInvoice(invoiceId: string, token: string): Promise<SharedInvoicePayload | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_public_shared_invoice", {
    p_invoice_id: invoiceId,
    p_token: token,
  });
  if (error) {
    console.error("Shared invoice lookup failed", error);
    return null;
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.invoice) return null;
  return row as SharedInvoicePayload;
}

```

### NEW FILE: `src/services/invoices/mutations.ts`

Server actions for secure links, print/PDF history and WhatsApp Business delivery.

File: src/services/invoices/mutations.ts

```ts
"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { buildAbsoluteUrl, createShareToken, hashShareToken } from "@/lib/invoices/share-token";
import { requireInvoiceContext } from "@/services/invoices/auth";
import { validateWhatsAppInvoice } from "@/validations/invoice-delivery";
import type { InvoiceActionResult, WhatsAppInvoiceInput } from "@/types/invoice-delivery";

function friendly(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const lower = message.toLowerCase();
  if (lower.includes("permission") || lower.includes("row-level security")) return "You do not have permission to perform this action.";
  if (lower.includes("invoice not found")) return "Invoice could not be found.";
  if (lower.includes("mobile")) return "Enter a valid WhatsApp mobile number.";
  return fallback;
}

async function ensureInvoiceOwned(invoiceId: string) {
  const context = await requireInvoiceContext("deliver");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id,invoice_number,customer_id")
    .eq("shop_id", context.shopId)
    .eq("id", invoiceId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Invoice not found.");
  return { context, supabase, invoice: data };
}

export async function createInvoiceShareAction(invoiceId: string): Promise<InvoiceActionResult> {
  try {
    const { context, supabase } = await ensureInvoiceOwned(invoiceId);
    const token = createShareToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from("invoice_deliveries")
      .insert({
        shop_id: context.shopId,
        invoice_id: invoiceId,
        delivery_type: "pdf",
        recipient: null,
        message: "Secure invoice share link generated",
        status: "sent",
        provider_message_id: `share_${crypto.randomUUID()}`,
        sent_at: new Date().toISOString(),
        share_token_hash: hashShareToken(token),
        share_expires_at: expiresAt,
        document_included: false,
        link_included: true,
      })
      .select("id")
      .single();
    if (error) throw error;
    revalidatePath(`/invoices/${invoiceId}`);
    return {
      ok: true,
      message: "Secure invoice link created.",
      url: buildAbsoluteUrl(`/invoice-share/${invoiceId}?token=${encodeURIComponent(token)}`),
      deliveryId: data.id,
    };
  } catch (error) {
    console.error("Create invoice share failed", error);
    return { ok: false, message: friendly(error, "Unable to create invoice link.") };
  }
}

export async function recordInvoiceDeliveryAction(invoiceId: string, type: "print" | "pdf"): Promise<InvoiceActionResult> {
  try {
    const { context, supabase } = await ensureInvoiceOwned(invoiceId);
    const { error } = await supabase.from("invoice_deliveries").insert({
      shop_id: context.shopId,
      invoice_id: invoiceId,
      delivery_type: type,
      recipient: null,
      message: type === "print" ? "Print dialog opened" : "Invoice PDF generated",
      status: "sent",
      sent_at: new Date().toISOString(),
      document_included: type === "pdf",
      link_included: false,
    });
    if (error) throw error;
    revalidatePath(`/invoices/${invoiceId}`);
    return { ok: true, message: type === "print" ? "Print dialog opened." : "PDF generated successfully." };
  } catch (error) {
    console.error("Record invoice delivery action failed", error);
    return { ok: false, message: friendly(error, "Unable to record invoice action.") };
  }
}

async function graphSend(to: string, payload: Record<string, unknown>) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const version = process.env.WHATSAPP_GRAPH_API_VERSION;
  if (!accessToken || !phoneNumberId || !version) {
    throw new Error("WhatsApp Business API is not configured on the server.");
  }

  const response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: to.replace(/^\+/, ""), ...payload }),
    cache: "no-store",
  });

  const result = (await response.json()) as { messages?: Array<{ id?: string }>; error?: { message?: string } };
  if (!response.ok) throw new Error(result.error?.message || "WhatsApp provider rejected the request.");
  return result.messages?.[0]?.id ?? null;
}

export async function sendInvoiceWhatsAppAction(input: WhatsAppInvoiceInput): Promise<InvoiceActionResult> {
  let deliveryId: string | null = null;
  try {
    const parsed = validateWhatsAppInvoice(input);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };

    const { context, supabase, invoice } = await ensureInvoiceOwned(parsed.data.invoiceId);
    const token = createShareToken();
    const tokenHash = hashShareToken(token);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const shareUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}?token=${encodeURIComponent(token)}`);
    const pdfUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}/pdf?token=${encodeURIComponent(token)}&format=a4`);

    const { data: delivery, error: insertError } = await supabase
      .from("invoice_deliveries")
      .insert({
        shop_id: context.shopId,
        invoice_id: invoice.id,
        delivery_type: "whatsapp",
        recipient: parsed.data.mobile,
        message: parsed.data.message,
        status: "processing",
        share_token_hash: tokenHash,
        share_expires_at: expiresAt,
        document_included: parsed.data.attachPdf,
        link_included: parsed.data.sendLink,
      })
      .select("id")
      .single();
    if (insertError) throw insertError;
    deliveryId = delivery.id;

    let providerMessageId: string | null = null;
    const body = parsed.data.sendLink ? `${parsed.data.message}\n\nInvoice: ${shareUrl}` : parsed.data.message;

    if (parsed.data.attachPdf) {
      providerMessageId = await graphSend(parsed.data.mobile, {
        type: "document",
        document: {
          link: pdfUrl,
          filename: `${invoice.invoice_number}.pdf`,
          caption: body.slice(0, 1024),
        },
      });
    } else {
      providerMessageId = await graphSend(parsed.data.mobile, {
        type: "text",
        text: { preview_url: true, body },
      });
    }

    const { error: updateError } = await supabase
      .from("invoice_deliveries")
      .update({
        status: "sent",
        provider_message_id: providerMessageId,
        sent_at: new Date().toISOString(),
        error_message: null,
      })
      .eq("shop_id", context.shopId)
      .eq("id", delivery.id);
    if (updateError) throw updateError;

    revalidatePath(`/invoices/${invoice.id}`);
    revalidatePath("/invoices");
    return { ok: true, message: "Invoice sent successfully via WhatsApp.", url: shareUrl, deliveryId: delivery.id };
  } catch (error) {
    console.error("WhatsApp invoice send failed", error);
    if (deliveryId) {
      try {
        const { context } = await requireInvoiceContext("deliver");
        const supabase = await createClient();
        await supabase
          .from("invoice_deliveries")
          .update({
            status: "failed",
            error_message: error instanceof Error ? error.message.slice(0, 500) : "Unknown provider error",
          })
          .eq("shop_id", context.shopId)
          .eq("id", deliveryId);
      } catch (secondary) {
        console.error("Unable to mark WhatsApp delivery failed", secondary);
      }
    }
    return { ok: false, message: friendly(error, "Unable to send invoice via WhatsApp. Please try again.") };
  }
}

```

### NEW FILE: `src/lib/invoices/share-token.ts`

Server-only secure token generation and absolute invoice-share URLs.

File: src/lib/invoices/share-token.ts

```ts
import "server-only";
import crypto from "node:crypto";

export function createShareToken() {
  return crypto.randomBytes(32).toString("hex");
}

export function hashShareToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function buildAbsoluteUrl(path: string) {
  const base = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  if (!base) throw new Error("NEXT_PUBLIC_APP_URL is required to generate invoice sharing links.");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

```

### NEW FILE: `src/lib/invoices/pdf.ts`

Dependency-free server PDF generator supporting A4, A5, 80mm and 58mm output.

File: src/lib/invoices/pdf.ts

```ts
import "server-only";
import type { InvoiceDetail, PrintFormat } from "@/types/invoice-delivery";

const pages: Record<PrintFormat, { width: number; height: number; margin: number; font: number }> = {
  a4: { width: 595, height: 842, margin: 42, font: 9 },
  a5: { width: 420, height: 595, margin: 28, font: 8 },
  "80mm": { width: 227, height: 760, margin: 12, font: 7 },
  "58mm": { width: 164, height: 760, margin: 9, font: 6 },
};

function esc(value: unknown) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function amount(value: unknown) {
  const n = Number(value ?? 0);
  return `INR ${Number.isFinite(n) ? n.toFixed(2) : "0.00"}`;
}

function clip(text: string, max: number) {
  return text.length > max ? `${text.slice(0, Math.max(1, max - 3))}...` : text;
}

export function createInvoicePdf(invoice: InvoiceDetail, format: PrintFormat = "a4") {
  const page = pages[format];
  const thermal = format === "80mm" || format === "58mm";
  const lineGap = page.font + 5;
  const maxChars = thermal ? (format === "58mm" ? 31 : 44) : 90;
  const lines: Array<{ text: string; size?: number; gap?: number }> = [];

  lines.push({ text: invoice.shop.name, size: thermal ? page.font + 4 : 17, gap: thermal ? 8 : 12 });
  if (invoice.shop.address) lines.push({ text: clip(invoice.shop.address, maxChars) });
  const shopLocality = [invoice.shop.city, invoice.shop.state, invoice.shop.postal_code].filter(Boolean).join(", ");
  if (shopLocality) lines.push({ text: clip(shopLocality, maxChars) });
  if (invoice.shop.mobile) lines.push({ text: `Phone: ${invoice.shop.mobile}` });
  if (invoice.shop.gst_number) lines.push({ text: `GSTIN: ${invoice.shop.gst_number}` });
  lines.push({ text: "" });
  lines.push({ text: "INVOICE", size: thermal ? page.font + 2 : 13 });
  lines.push({ text: `Invoice No: ${invoice.invoice_number}` });
  lines.push({ text: `Date: ${new Date(invoice.invoice_date).toLocaleString("en-IN")}` });
  lines.push({ text: `Status: ${invoice.payment_status.toUpperCase()}` });
  lines.push({ text: "" });
  lines.push({ text: `Bill To: ${invoice.customer?.name ?? "Walk-in Customer"}` });
  if (invoice.customer?.mobile) lines.push({ text: `Mobile: ${invoice.customer.mobile}` });
  if (invoice.customer?.address) lines.push({ text: clip(invoice.customer.address, maxChars) });
  if (invoice.customer?.gst_number) lines.push({ text: `GSTIN: ${invoice.customer.gst_number}` });
  lines.push({ text: "" });
  lines.push({ text: thermal ? "ITEM / QTY / RATE / TOTAL" : "Items", size: page.font + 1 });

  invoice.items.forEach((item, index) => {
    if (thermal) {
      lines.push({ text: `${index + 1}. ${clip(item.product_name, maxChars - 3)}` });
      lines.push({ text: `   ${item.quantity} x ${amount(item.selling_price)} = ${amount(item.line_total)}` });
      if (Number(item.discount_amount) > 0 || Number(item.tax_amount) > 0) {
        lines.push({ text: `   Disc ${amount(item.discount_amount)} | Tax ${amount(item.tax_amount)}` });
      }
    } else {
      lines.push({ text: `${index + 1}. ${clip(item.product_name, 40)} | Qty ${item.quantity} | Rate ${amount(item.selling_price)} | Disc ${amount(item.discount_amount)} | Tax ${amount(item.tax_amount)} | Total ${amount(item.line_total)}` });
    }
  });

  lines.push({ text: "" });
  lines.push({ text: `Subtotal: ${amount(invoice.subtotal)}` });
  lines.push({ text: `Item Discount: ${amount(invoice.item_discount)}` });
  lines.push({ text: `Invoice Discount: ${amount(invoice.invoice_discount)}` });
  lines.push({ text: `Tax: ${amount(invoice.tax_amount)}` });
  lines.push({ text: `Round Off: ${amount(invoice.round_off)}` });
  lines.push({ text: `Grand Total: ${amount(invoice.total_amount)}`, size: page.font + 2 });
  lines.push({ text: `Paid: ${amount(invoice.paid_amount)} | Due: ${amount(invoice.due_amount)}` });

  if (invoice.payments.length) {
    lines.push({ text: "" });
    lines.push({ text: "Payment Details", size: page.font + 1 });
    invoice.payments.forEach((p) => {
      lines.push({ text: `${p.payment_method.toUpperCase()} ${amount(p.amount)}${p.reference_number ? ` | Ref ${clip(p.reference_number, 24)}` : ""}` });
    });
  }

  lines.push({ text: "" });
  lines.push({ text: "Thank you for your business." });

  const content: string[] = ["BT", `/F1 ${page.font} Tf`];
  let y = page.height - page.margin;
  for (const line of lines) {
    const size = line.size ?? page.font;
    if (y < page.margin + 15) break;
    content.push(`/F1 ${size} Tf`);
    content.push(`1 0 0 1 ${page.margin} ${y} Tm`);
    content.push(`(${esc(line.text)}) Tj`);
    y -= line.gap ?? lineGap;
  }
  content.push("ET");
  const stream = content.join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  let body = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(body, "utf8"));
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(body, "utf8");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index += 1) {
    body += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(body, "utf8");
}

```

### NEW FILE: `src/components/invoices/invoice-ui.tsx`

Reusable invoice badges, headings and empty state.

File: src/components/invoices/invoice-ui.tsx

```tsx
import type { ReactNode } from "react";
import { CheckCircle2, Clock3, RotateCcw, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { InvoicePaymentStatus, InvoiceStatus } from "@/types/invoice-delivery";

export function InvoicePaymentBadge({ status }: { status: InvoicePaymentStatus }) {
  const map = {
    paid: { label: "Paid", cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400", icon: CheckCircle2 },
    partial: { label: "Partial", cls: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400", icon: Clock3 },
    unpaid: { label: "Unpaid", cls: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400", icon: XCircle },
    refunded: { label: "Refunded", cls: "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-400", icon: RotateCcw },
  } as const;
  const item = map[status];
  const Icon = item.icon;
  return <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold", item.cls)}><Icon className="size-3" />{item.label}</span>;
}

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  return <span className={cn("rounded-md px-2 py-1 text-[10px] font-medium capitalize",
    status === "completed" && "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    status === "held" && "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400",
    status === "draft" && "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400",
    status === "cancelled" && "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400",
  )}>{status}</span>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{children}</h2>{right}</div>;
}

export function EmptyInvoices() {
  return <div className="flex min-h-72 flex-col items-center justify-center px-6 text-center"><div className="mb-3 rounded-full bg-indigo-50 p-4 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"><Clock3 className="size-7" /></div><h3 className="text-sm font-semibold">No invoices found</h3><p className="mt-1 max-w-sm text-xs text-slate-400">Create a sale in Billnivo POS or change your invoice filters.</p></div>;
}

```

### NEW FILE: `src/components/invoices/invoice-filters.tsx`

Debounced database-backed invoice search and filters.

File: src/components/invoices/invoice-filters.tsx

```tsx
"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Filter, Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/primitives";

export function InvoiceFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");

  function update(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value && value !== "all") next.set(key, value); else next.delete(key);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  }

  useEffect(() => {
    const handle = window.setTimeout(() => update("query", query.trim()), 350);
    return () => window.clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const hasFilters = ["query", "paymentStatus", "status", "from", "to"].some((key) => params.has(key));

  return <div className="flex flex-col gap-2 border-b border-slate-200 p-3 dark:border-slate-800 lg:flex-row lg:items-center">
    <div className="relative min-w-0 flex-1 lg:max-w-md"><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"/><Input value={query} onChange={(event)=>setQuery(event.target.value)} placeholder="Search invoice number, customer or mobile" className="pl-9"/></div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex lg:flex-1">
      <Select value={params.get("paymentStatus") ?? "all"} onChange={(e)=>update("paymentStatus",e.target.value)} className="lg:w-36"><option value="all">Payment Status</option><option value="paid">Paid</option><option value="partial">Partial</option><option value="unpaid">Unpaid</option><option value="refunded">Refunded</option></Select>
      <Select value={params.get("status") ?? "all"} onChange={(e)=>update("status",e.target.value)} className="lg:w-32"><option value="all">Invoice Status</option><option value="completed">Completed</option><option value="held">Held</option><option value="draft">Draft</option><option value="cancelled">Cancelled</option></Select>
      <Input type="date" value={params.get("from") ?? ""} onChange={(e)=>update("from",e.target.value)} aria-label="From date" className="lg:w-36"/>
      <Input type="date" value={params.get("to") ?? ""} onChange={(e)=>update("to",e.target.value)} aria-label="To date" className="lg:w-36"/>
    </div>
    <div className="flex items-center gap-2 text-[10px] text-slate-400"><Filter className="size-3.5"/>Filters{hasFilters && <button type="button" onClick={()=>router.replace(pathname)} className="inline-flex items-center gap-1 rounded px-2 py-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"><X className="size-3"/>Clear</button>}</div>
  </div>;
}

```

### NEW FILE: `src/components/invoices/invoice-pagination.tsx`

Database pagination controls.

File: src/components/invoices/invoice-pagination.tsx

```tsx
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function InvoicePagination({ page, pageSize, count, totalPages, params }: { page:number; pageSize:number; count:number; totalPages:number; params:Record<string,string|undefined> }) {
  function href(nextPage:number){const q=new URLSearchParams();Object.entries(params).forEach(([k,v])=>{if(v && k!=="page")q.set(k,v)});q.set("page",String(nextPage));return `/invoices?${q.toString()}`;}
  const first=count===0?0:(page-1)*pageSize+1;const last=Math.min(count,page*pageSize);
  return <div className="flex flex-col gap-2 border-t border-slate-200 px-3 py-2 text-[10px] text-slate-400 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"><span>Showing {first} to {last} of {count} invoices</span><div className="flex items-center gap-1"><Link aria-disabled={page<=1} href={page<=1?href(1):href(page-1)} className="inline-flex size-7 items-center justify-center rounded border border-slate-200 bg-white aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900"><ChevronLeft className="size-3.5"/></Link><span className="min-w-20 text-center">Page {page} of {totalPages}</span><Link aria-disabled={page>=totalPages} href={page>=totalPages?href(totalPages):href(page+1)} className="inline-flex size-7 items-center justify-center rounded border border-slate-200 bg-white aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900"><ChevronRight className="size-3.5"/></Link></div></div>;
}

```

### NEW FILE: `src/components/invoices/invoice-table.tsx`

Responsive invoice transaction table.

File: src/components/invoices/invoice-table.tsx

```tsx
import Link from "next/link";
import { Eye, MessageCircle, MoreHorizontal } from "lucide-react";
import { money } from "@/lib/money";
import type { InvoiceListItem } from "@/types/invoice-delivery";
import { EmptyInvoices, InvoicePaymentBadge, InvoiceStatusBadge } from "@/components/invoices/invoice-ui";

export function InvoiceTable({ invoices }: { invoices: InvoiceListItem[] }) {
  if (!invoices.length) return <EmptyInvoices />;
  return <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400 dark:bg-slate-950/40"><tr><th className="px-3 py-2">Invoice</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Customer</th><th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2 text-right">Paid</th><th className="px-3 py-2 text-right">Due</th><th className="px-3 py-2">Payment</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Delivery</th><th className="px-3 py-2 text-right">Actions</th></tr></thead><tbody className="divide-y divide-slate-100 dark:divide-slate-800">
    {invoices.map((invoice)=><tr key={invoice.id} className="text-xs hover:bg-slate-50/70 dark:hover:bg-slate-800/40"><td className="px-3 py-2.5"><Link href={`/invoices/${invoice.id}`} className="font-semibold text-slate-800 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400">{invoice.invoice_number}</Link><div className="mt-0.5 text-[10px] text-slate-400">{invoice.item_count} items</div></td><td className="px-3 py-2.5 text-slate-500 dark:text-slate-300">{new Date(invoice.invoice_date).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"})}</td><td className="px-3 py-2.5"><div className="font-medium">{invoice.customer_name ?? "Walk-in Customer"}</div><div className="text-[10px] text-slate-400">{invoice.customer_mobile ?? "No mobile"}</div></td><td className="px-3 py-2.5 text-right font-semibold">{money(invoice.total_amount)}</td><td className="px-3 py-2.5 text-right text-emerald-600">{money(invoice.paid_amount)}</td><td className="px-3 py-2.5 text-right text-rose-500">{money(invoice.due_amount)}</td><td className="px-3 py-2.5"><InvoicePaymentBadge status={invoice.payment_status}/></td><td className="px-3 py-2.5"><InvoiceStatusBadge status={invoice.status}/></td><td className="px-3 py-2.5"><div className="flex items-center gap-1 text-[10px] text-slate-400"><MessageCircle className="size-3"/>{invoice.delivery_count}{invoice.last_delivery_status?` · ${invoice.last_delivery_status}`:""}</div></td><td className="px-3 py-2.5"><div className="flex justify-end gap-1"><Link href={`/invoices/${invoice.id}`} title="View invoice" className="inline-flex size-7 items-center justify-center rounded border border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Eye className="size-3.5"/></Link><button type="button" title="More" className="inline-flex size-7 items-center justify-center rounded border border-slate-200 dark:border-slate-700"><MoreHorizontal className="size-3.5"/></button></div></td></tr>)}
  </tbody></table></div>;
}

```

### NEW FILE: `src/components/invoices/invoice-preview.tsx`

Invoice document preview matching the Billnivo reference layout.

File: src/components/invoices/invoice-preview.tsx

```tsx
import { Building2, CreditCard, ReceiptText, UserRound } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { money, quantity } from "@/lib/money";
import type { InvoiceDetail } from "@/types/invoice-delivery";
import { InvoicePaymentBadge, SectionTitle } from "@/components/invoices/invoice-ui";

function AddressLines({ value }: { value: string | null | undefined }) {
  if (!value) return <span className="text-slate-400">Not provided</span>;
  return <>{value}</>;
}

export function InvoicePreview({ invoice }: { invoice: InvoiceDetail }) {
  return <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
    <Card className="overflow-hidden shadow-sm">
      <div className="border-b border-slate-200 p-4 dark:border-slate-800 sm:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex gap-3"><div className="flex size-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"><ReceiptText className="size-5"/></div><div><div className="text-lg font-bold">Billnivo</div><div className="mt-1 text-xs font-semibold">{invoice.shop.name}</div><div className="mt-1 max-w-md text-[10px] leading-5 text-slate-400"><AddressLines value={invoice.shop.address}/>{invoice.shop.city?`, ${invoice.shop.city}`:""}{invoice.shop.state?`, ${invoice.shop.state}`:""}{invoice.shop.postal_code?` - ${invoice.shop.postal_code}`:""}<br/>{invoice.shop.gst_number?`GSTIN: ${invoice.shop.gst_number}`:""}{invoice.shop.mobile?<><br/>Ph: {invoice.shop.mobile}</>:null}</div></div></div>
          <div className="min-w-52"><div className="text-right text-sm font-bold tracking-wide">INVOICE</div><dl className="mt-2 grid grid-cols-[90px_1fr] gap-y-1 text-[10px]"><dt className="text-slate-400">Invoice No.</dt><dd className="font-semibold">{invoice.invoice_number}</dd><dt className="text-slate-400">Invoice Date</dt><dd>{new Date(invoice.invoice_date).toLocaleDateString("en-IN")}</dd><dt className="text-slate-400">Due Date</dt><dd>{Number(invoice.due_amount)>0?"As agreed":"Paid"}</dd></dl></div>
        </div>
      </div>

      <div className="grid gap-4 border-b border-slate-200 p-4 dark:border-slate-800 sm:grid-cols-2 sm:p-5">
        <div><div className="mb-2 flex items-center gap-2 text-xs font-semibold"><UserRound className="size-3.5 text-indigo-500"/>Billed To</div><div className="text-xs font-medium">{invoice.customer?.name??"Walk-in Customer"}</div><div className="mt-1 text-[10px] leading-5 text-slate-400"><AddressLines value={invoice.customer?.address}/>{invoice.customer?.gst_number ? <><br/>GSTIN: {invoice.customer.gst_number}</> : null}</div></div>
        <div><div className="mb-2 flex items-center gap-2 text-xs font-semibold"><Building2 className="size-3.5 text-indigo-500"/>Customer Details</div><dl className="grid grid-cols-[100px_1fr] gap-y-1 text-[10px]"><dt className="text-slate-400">Mobile</dt><dd>{invoice.customer?.mobile??"—"}</dd><dt className="text-slate-400">Email</dt><dd className="truncate">{invoice.customer?.email??"—"}</dd><dt className="text-slate-400">Cashier</dt><dd>{invoice.cashier?.full_name??"—"}</dd></dl></div>
      </div>

      <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left"><thead className="bg-slate-50 text-[10px] text-slate-500 dark:bg-slate-950/40"><tr><th className="px-4 py-2">Product</th><th className="px-3 py-2 text-right">Qty</th><th className="px-3 py-2 text-right">Rate</th><th className="px-3 py-2 text-right">Tax</th><th className="px-3 py-2 text-right">Discount</th><th className="px-4 py-2 text-right">Total</th></tr></thead><tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">{invoice.items.map(item=><tr key={item.id}><td className="px-4 py-2.5"><div className="font-medium">{item.product_name}</div><div className="text-[9px] text-slate-400">{item.sku||"No SKU"}</div></td><td className="px-3 py-2.5 text-right">{quantity(item.quantity)}</td><td className="px-3 py-2.5 text-right">{money(item.selling_price)}</td><td className="px-3 py-2.5 text-right">{money(item.tax_amount)}<div className="text-[9px] text-slate-400">{item.tax_rate}%</div></td><td className="px-3 py-2.5 text-right">{money(item.discount_amount)}</td><td className="px-4 py-2.5 text-right font-semibold">{money(item.line_total)}</td></tr>)}</tbody></table></div>

      <div className="grid gap-4 border-t border-slate-200 p-4 dark:border-slate-800 sm:grid-cols-2 sm:p-5"><div><div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Amount in words</div><p className="mt-2 text-xs text-slate-500">Total payable amount: {money(invoice.total_amount)}</p><div className="mt-5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Terms & Conditions</div><ul className="mt-2 list-disc space-y-1 pl-4 text-[10px] text-slate-400"><li>Goods once sold will not be taken back unless permitted by shop policy.</li><li>Payment and tax details are based on the recorded invoice.</li></ul></div><div className="space-y-2 text-xs"><div className="flex justify-between"><span className="text-slate-400">Subtotal</span><span>{money(invoice.subtotal)}</span></div><div className="flex justify-between"><span className="text-slate-400">Item Discount</span><span className="text-emerald-600">- {money(invoice.item_discount)}</span></div><div className="flex justify-between"><span className="text-slate-400">Invoice Discount</span><span className="text-emerald-600">- {money(invoice.invoice_discount)}</span></div><div className="flex justify-between"><span className="text-slate-400">Tax</span><span>{money(invoice.tax_amount)}</span></div><div className="flex justify-between"><span className="text-slate-400">Round Off</span><span>{money(invoice.round_off)}</span></div><div className="mt-2 flex justify-between border-t border-dashed border-slate-200 pt-3 text-base font-bold dark:border-slate-700"><span>Grand Total</span><span className="text-indigo-600 dark:text-indigo-400">{money(invoice.total_amount)}</span></div></div></div>
    </Card>

    <div className="space-y-3">
      <Card className="p-4"><SectionTitle>Invoice Summary</SectionTitle><div className="space-y-2 text-xs"><div className="flex justify-between"><span className="text-slate-400">Grand Total</span><strong>{money(invoice.total_amount)}</strong></div><div className="flex justify-between"><span className="text-slate-400">Paid Amount</span><span className="text-emerald-600">{money(invoice.paid_amount)}</span></div><div className="flex justify-between"><span className="text-slate-400">Outstanding</span><span className="text-rose-500">{money(invoice.due_amount)}</span></div><div className="pt-2"><InvoicePaymentBadge status={invoice.payment_status}/></div></div></Card>
      <Card className="p-4"><SectionTitle>Payment Details</SectionTitle>{invoice.payments.length===0?<p className="text-xs text-slate-400">No payment records.</p>:<div className="space-y-2">{invoice.payments.map(payment=><div key={payment.id} className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-950/50"><div className="flex items-center justify-between"><span className="inline-flex items-center gap-1.5 font-semibold capitalize"><CreditCard className="size-3.5 text-indigo-500"/>{payment.payment_method}</span><strong>{money(payment.amount)}</strong></div><div className="mt-1 text-[10px] text-slate-400">{payment.reference_number||payment.payment_number||"No reference"}</div></div>)}</div>}</Card>
    </div>
  </div>;
}

```

### NEW FILE: `src/components/invoices/delivery-history.tsx`

Invoice delivery/send history from invoice_deliveries.

File: src/components/invoices/delivery-history.tsx

```tsx
import { CheckCircle2, Clock3, FileDown, MessageCircle, Printer, XCircle } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { InvoiceDeliveryDetail } from "@/types/invoice-delivery";

export function DeliveryHistory({ deliveries }: { deliveries: InvoiceDeliveryDetail[] }) {
  return <Card className="p-4"><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">Invoice Sent History</h2><span className="text-[10px] text-slate-400">{deliveries.length} events</span></div>{deliveries.length===0?<div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400 dark:border-slate-700">No invoice delivery activity yet.</div>:<div className="space-y-2">{deliveries.map((item)=>{const TypeIcon=item.delivery_type==="whatsapp"?MessageCircle:item.delivery_type==="print"?Printer:FileDown;const StateIcon=item.status==="failed"?XCircle:item.status==="processing"||item.status==="pending"?Clock3:CheckCircle2;return <div key={item.id} className="flex gap-3 rounded-lg border border-slate-100 p-3 dark:border-slate-800"><div className="mt-0.5 rounded-md bg-slate-100 p-1.5 dark:bg-slate-800"><TypeIcon className="size-3.5"/></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-semibold capitalize">{item.delivery_type}</span><span className={cn("inline-flex items-center gap-1 text-[10px]",item.status==="failed"?"text-rose-500":item.status==="processing"||item.status==="pending"?"text-amber-500":"text-emerald-500")}><StateIcon className="size-3"/>{item.status}</span></div><p className="mt-1 truncate text-[10px] text-slate-400">{item.recipient||item.message||"Billnivo invoice action"}</p>{item.error_message&&<p className="mt-1 text-[10px] text-rose-500">{item.error_message}</p>}<p className="mt-1 text-[9px] text-slate-400">{new Date(item.created_at).toLocaleString("en-IN")}</p></div></div>})}</div>}</Card>;
}

```

### NEW FILE: `src/components/invoices/print-dialog.tsx`

A4/A5/thermal print format selection and print preview.

File: src/components/invoices/print-dialog.tsx

```tsx
"use client";

import { useState } from "react";
import { ExternalLink, Printer, X } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { recordInvoiceDeliveryAction } from "@/services/invoices/mutations";
import type { PrintFormat } from "@/types/invoice-delivery";
import { cn } from "@/lib/utils";
import { useBillnivo } from "@/providers/billnivo-provider";

const formats: Array<{ id: PrintFormat; label: string; meta: string }> = [
  { id: "a4", label: "A4", meta: "210 × 297 mm" },
  { id: "a5", label: "A5", meta: "148 × 210 mm" },
  { id: "80mm", label: "80mm Thermal", meta: "80 mm receipt" },
  { id: "58mm", label: "58mm Thermal", meta: "58 mm receipt" },
];

export function PrintDialog({ invoiceId, open, onClose }: { invoiceId:string; open:boolean; onClose:()=>void }) {
  const [format,setFormat]=useState<PrintFormat>("a4");
  const [processing,setProcessing]=useState(false);
  const { addToast }=useBillnivo();
  if(!open)return null;

  async function printInvoice(){
    setProcessing(true);
    const result=await recordInvoiceDeliveryAction(invoiceId,"print");
    if(!result.ok){addToast("Print preparation failed","error",result.message);setProcessing(false);return;}
    const win=window.open(`/invoices/${invoiceId}/print?format=${format}`,"_blank"); if(win) win.opener=null;
    if(!win){addToast("Unable to open print preview","error","Allow pop-ups for Billnivo and try again.");setProcessing(false);return;}
    addToast("Print preview opened","success","Use the browser print dialog to send the invoice to your printer.");
    setProcessing(false);onClose();
  }

  return <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/45 p-3"><div className="max-h-[92vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1d2a]"><div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700"><div><h2 className="text-sm font-semibold">Print Invoice</h2><p className="text-[10px] text-slate-400">Select a print format and preview it before printing.</p></div><button onClick={onClose} className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4"/></button></div><div className="grid min-h-0 gap-0 md:grid-cols-[220px_1fr]"><div className="border-b border-slate-200 p-4 dark:border-slate-700 md:border-b-0 md:border-r"><p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Print format</p><div className="space-y-2">{formats.map(item=><button key={item.id} onClick={()=>setFormat(item.id)} className={cn("w-full rounded-lg border p-3 text-left transition",format===item.id?"border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/10 dark:bg-indigo-500/10":"border-slate-200 hover:border-slate-300 dark:border-slate-700")}><div className="text-xs font-semibold">{item.label}</div><div className="mt-0.5 text-[10px] text-slate-400">{item.meta}</div></button>)}</div></div><div className="p-4"><div className="mb-2 flex items-center justify-between"><span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Preview</span><a target="_blank" rel="noreferrer" href={`/invoices/${invoiceId}/print?format=${format}`} className="inline-flex items-center gap-1 text-[10px] text-indigo-600"><ExternalLink className="size-3"/>Open full preview</a></div><div className="h-[380px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-950"><iframe title="Invoice print preview" src={`/invoices/${invoiceId}/print?format=${format}&preview=1`} className="h-full w-full bg-white"/></div></div></div><div className="flex justify-end gap-2 border-t border-slate-200 p-3 dark:border-slate-700"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={printInvoice} loading={processing}><Printer className="size-4"/>Print</Button></div></div></div>;
}

```

### NEW FILE: `src/components/invoices/whatsapp-dialog.tsx`

WhatsApp number/message/options form with sending/error states.

File: src/components/invoices/whatsapp-dialog.tsx

```tsx
"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, FileText, Link2, LoaderCircle, MessageCircle, X } from "lucide-react";
import { Button, Field, Input, Textarea } from "@/components/ui/primitives";
import { sendInvoiceWhatsAppAction } from "@/services/invoices/mutations";
import type { InvoiceDetail } from "@/types/invoice-delivery";
import { useBillnivo } from "@/providers/billnivo-provider";

export function WhatsAppDialog({ invoice, open, onClose }: { invoice:InvoiceDetail; open:boolean; onClose:()=>void }) {
  const defaultMessage=useMemo(()=>`Thank you for shopping with ${invoice.shop.name}. Your invoice ${invoice.invoice_number} for ${new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(Number(invoice.total_amount))} is ready.`,[invoice]);
  const [mobile,setMobile]=useState(invoice.customer?.mobile??"");
  const [message,setMessage]=useState(defaultMessage);
  const [sendLink,setSendLink]=useState(true);
  const [attachPdf,setAttachPdf]=useState(true);
  const [sending,setSending]=useState(false);
  const [errors,setErrors]=useState<Record<string,string>>({});
  const { addToast }=useBillnivo();
  if(!open)return null;

  async function submit(){setSending(true);setErrors({});const result=await sendInvoiceWhatsAppAction({invoiceId:invoice.id,mobile,message,sendLink,attachPdf});if(!result.ok){setErrors(result.fieldErrors??{});addToast("WhatsApp failed","error",result.message);setSending(false);return;}addToast("WhatsApp sent successfully","success",`Invoice sent to ${mobile}.`);setSending(false);onClose();window.location.reload();}

  return <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/45 p-3"><div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1d2a]"><div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700"><div><h2 className="text-sm font-semibold">WhatsApp Invoice</h2><p className="text-[10px] text-slate-400">Send a secure invoice link and optional PDF through WhatsApp Business.</p></div><button onClick={onClose}><X className="size-4"/></button></div><div className="space-y-4 p-4"><Field label="Customer Mobile" required error={errors.mobile}><Input value={mobile} onChange={e=>setMobile(e.target.value)} placeholder="+91 98765 43210"/></Field><Field label="Message Preview" required error={errors.message}><Textarea rows={5} value={message} maxLength={1000} onChange={e=>setMessage(e.target.value)}/><div className="mt-1 text-right text-[9px] text-slate-400">{message.length}/1000</div></Field><div><p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Delivery options</p><label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-700"><span className="flex items-center gap-2"><Link2 className="size-4 text-indigo-500"/><span><span className="block text-xs font-medium">Send as Link</span><span className="block text-[10px] text-slate-400">Customer receives a secure 7-day invoice link.</span></span></span><input type="checkbox" checked={sendLink} onChange={e=>setSendLink(e.target.checked)} className="size-4 accent-indigo-600"/></label><label className="mt-2 flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-700"><span className="flex items-center gap-2"><FileText className="size-4 text-indigo-500"/><span><span className="block text-xs font-medium">Attach PDF</span><span className="block text-[10px] text-slate-400">WhatsApp receives the invoice PDF from a secure temporary URL.</span></span></span><input type="checkbox" checked={attachPdf} onChange={e=>setAttachPdf(e.target.checked)} className="size-4 accent-indigo-600"/></label>{errors.delivery&&<p className="mt-1 text-[10px] text-rose-500">{errors.delivery}</p>}</div>{sending?<div className="flex items-center gap-3 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-indigo-700 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-300"><LoaderCircle className="size-4 animate-spin"/><div><p className="text-xs font-semibold">WhatsApp sending...</p><p className="text-[10px] opacity-80">Please wait while Billnivo contacts the configured provider.</p></div></div>:<div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-[10px] text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"><CheckCircle2 className="size-4"/>Invoice content is ready to send.</div>}</div><div className="flex justify-end gap-2 border-t border-slate-200 p-3 dark:border-slate-700"><Button variant="secondary" onClick={onClose} disabled={sending}>Cancel</Button><Button onClick={submit} loading={sending}><MessageCircle className="size-4"/>Send Invoice</Button></div></div></div>;
}

```

### NEW FILE: `src/components/invoices/invoice-actions.tsx`

Print, PDF, WhatsApp and secure-link actions.

File: src/components/invoices/invoice-actions.tsx

```tsx
"use client";

import { useState } from "react";
import { Copy, Download, MessageCircle, Printer, Share2 } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { PrintDialog } from "@/components/invoices/print-dialog";
import { WhatsAppDialog } from "@/components/invoices/whatsapp-dialog";
import { createInvoiceShareAction, recordInvoiceDeliveryAction } from "@/services/invoices/mutations";
import type { InvoiceDetail } from "@/types/invoice-delivery";
import { useBillnivo } from "@/providers/billnivo-provider";

export function InvoiceActions({ invoice }: { invoice: InvoiceDetail }) {
  const [printOpen,setPrintOpen]=useState(false);
  const [whatsAppOpen,setWhatsAppOpen]=useState(false);
  const [busy,setBusy]=useState<"pdf"|"link"|null>(null);
  const { addToast }=useBillnivo();

  async function downloadPdf(){setBusy("pdf");const result=await recordInvoiceDeliveryAction(invoice.id,"pdf");if(!result.ok){addToast("PDF generation failed","error",result.message);setBusy(null);return;}window.location.href=`/invoices/${invoice.id}/pdf?format=a4`;addToast("PDF ready","success","Your invoice PDF download has started.");setBusy(null);}
  async function copyLink(){setBusy("link");const result=await createInvoiceShareAction(invoice.id);if(!result.ok||!result.url){addToast("Unable to create invoice link","error",result.message);setBusy(null);return;}await navigator.clipboard.writeText(result.url);addToast("Invoice link copied","success","A secure 7-day invoice link was copied to your clipboard.");setBusy(null);}

  return <><div className="flex flex-wrap gap-2"><Button variant="secondary" size="sm" onClick={()=>setPrintOpen(true)}><Printer className="size-3.5"/>Print</Button><Button variant="secondary" size="sm" loading={busy==="pdf"} onClick={downloadPdf}><Download className="size-3.5"/>Download PDF</Button><Button variant="secondary" size="sm" onClick={()=>setWhatsAppOpen(true)} className="text-emerald-600 dark:text-emerald-400"><MessageCircle className="size-3.5"/>WhatsApp</Button><Button variant="secondary" size="sm" loading={busy==="link"} onClick={copyLink}><Copy className="size-3.5"/>Copy Link</Button><Button variant="ghost" size="sm" onClick={()=>navigator.share?.({title:`Invoice ${invoice.invoice_number}`,text:`Invoice ${invoice.invoice_number}`}).catch(()=>undefined)}><Share2 className="size-3.5"/><span className="hidden sm:inline">Share</span></Button></div><PrintDialog invoiceId={invoice.id} open={printOpen} onClose={()=>setPrintOpen(false)}/><WhatsAppDialog invoice={invoice} open={whatsAppOpen} onClose={()=>setWhatsAppOpen(false)}/></>;
}

```

### NEW FILE: `src/components/invoices/print-trigger.tsx`

Client print trigger used by the dedicated print document route.

File: src/components/invoices/print-trigger.tsx

```tsx
"use client";
import { useEffect } from "react";

export function PrintTrigger({ autoPrint }: { autoPrint: boolean }) {
  useEffect(()=>{if(autoPrint){const timer=window.setTimeout(()=>window.print(),250);return()=>window.clearTimeout(timer)}},[autoPrint]);
  return null;
}

```

### NEW FILE: `src/app/invoices/page.tsx`

Protected invoice list page.

File: src/app/invoices/page.tsx

```tsx
import { ReceiptText } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { InvoiceFilters } from "@/components/invoices/invoice-filters";
import { InvoicePagination } from "@/components/invoices/invoice-pagination";
import { InvoiceTable } from "@/components/invoices/invoice-table";
import { getInvoiceList } from "@/services/invoices/queries";
import type { InvoicePaymentStatus, InvoiceStatus } from "@/types/invoice-delivery";

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ query?:string;paymentStatus?:InvoicePaymentStatus;status?:InvoiceStatus;from?:string;to?:string;page?:string }> }) {
  const p=await searchParams;
  const list=await getInvoiceList({query:p.query,paymentStatus:p.paymentStatus??"all",status:p.status??"all",dateFrom:p.from,dateTo:p.to,page:Number(p.page??1),pageSize:20});
  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]"><div className="mb-4 flex items-end justify-between gap-3"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Invoices</div><h1 className="flex items-center gap-2 text-xl font-semibold"><ReceiptText className="size-5 text-indigo-500"/>Invoices</h1><p className="mt-1 text-[11px] text-slate-400">View, print, download and securely share customer invoices.</p></div></div><Card className="overflow-hidden shadow-sm"><InvoiceFilters/><InvoiceTable invoices={list.invoices}/><InvoicePagination page={list.page} pageSize={list.pageSize} count={list.count} totalPages={list.totalPages} params={p}/></Card></div></div>;
}

```

### NEW FILE: `src/app/invoices/loading.tsx`

Invoice-list skeleton state.

File: src/app/invoices/loading.tsx

```tsx
import { Card, Skeleton } from "@/components/ui/primitives";
export default function Loading(){return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-5 dark:bg-[#071521]"><div className="mx-auto max-w-[1500px]"><Skeleton className="h-6 w-32"/><Skeleton className="mt-2 h-3 w-72"/><Card className="mt-4 p-4"><Skeleton className="h-9 w-full"/><div className="mt-4 space-y-2">{Array.from({length:8}).map((_,i)=><Skeleton key={i} className="h-12 w-full"/>)}</div></Card></div></div>}

```

### NEW FILE: `src/app/invoices/error.tsx`

Invoice-list error boundary.

File: src/app/invoices/error.tsx

```tsx
"use client";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/primitives";
export default function ErrorPage({reset}:{error:Error&{digest?:string};reset:()=>void}){return <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center bg-slate-50 p-6 dark:bg-[#071521]"><div className="max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm dark:border-rose-500/20 dark:bg-slate-900"><AlertTriangle className="mx-auto size-8 text-rose-500"/><h2 className="mt-3 text-base font-semibold">Unable to load invoices</h2><p className="mt-1 text-xs text-slate-400">Something went wrong while loading invoice data. Please try again.</p><Button className="mt-4" onClick={reset}><RotateCcw className="size-4"/>Retry</Button></div></div>}

```

### NEW FILE: `src/app/invoices/[id]/page.tsx`

Protected invoice detail and delivery page.

File: src/app/invoices/[id]/page.tsx

```tsx
import { notFound } from "next/navigation";
import { InvoiceActions } from "@/components/invoices/invoice-actions";
import { InvoicePreview } from "@/components/invoices/invoice-preview";
import { DeliveryHistory } from "@/components/invoices/delivery-history";
import { InvoicePaymentBadge } from "@/components/invoices/invoice-ui";
import { getInvoiceDetail } from "@/services/invoices/queries";

export default async function InvoiceDetailPage({params}:{params:Promise<{id:string}>}){const {id}=await params;const invoice=await getInvoiceDetail(id);if(!invoice)notFound();return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]"><div className="mb-4"><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Invoices <span className="mx-1">›</span> {invoice.invoice_number}</div><div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between"><div><div className="flex items-center gap-2"><h1 className="text-xl font-semibold">Invoice {invoice.invoice_number}</h1><InvoicePaymentBadge status={invoice.payment_status}/></div><div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[10px] text-slate-400"><span>Date <strong className="ml-1 font-medium text-slate-600 dark:text-slate-300">{new Date(invoice.invoice_date).toLocaleString("en-IN")}</strong></span><span>Customer <strong className="ml-1 font-medium text-slate-600 dark:text-slate-300">{invoice.customer?.name??"Walk-in Customer"}</strong></span><span>Cashier <strong className="ml-1 font-medium text-slate-600 dark:text-slate-300">{invoice.cashier?.full_name??"—"}</strong></span></div></div><InvoiceActions invoice={invoice}/></div></div><InvoicePreview invoice={invoice}/><div className="mt-3"><DeliveryHistory deliveries={invoice.deliveries}/></div></div></div>}

```

### NEW FILE: `src/app/invoices/[id]/loading.tsx`

Invoice detail loading state.

File: src/app/invoices/[id]/loading.tsx

```tsx
import { Card, Skeleton } from "@/components/ui/primitives";
export default function Loading(){return <div className="bg-slate-50 p-5 dark:bg-[#071521]"><div className="mx-auto max-w-[1500px]"><Skeleton className="h-7 w-60"/><div className="mt-4 grid gap-3 xl:grid-cols-[1fr_300px]"><Card className="p-5"><Skeleton className="h-[520px] w-full"/></Card><div className="space-y-3"><Card className="p-4"><Skeleton className="h-40"/></Card><Card className="p-4"><Skeleton className="h-48"/></Card></div></div></div></div>}

```

### NEW FILE: `src/app/invoices/[id]/print/page.tsx`

Authenticated print document for A4/A5/80mm/58mm.

File: src/app/invoices/[id]/print/page.tsx

```tsx
import { notFound } from "next/navigation";
import { PrintTrigger } from "@/components/invoices/print-trigger";
import { money, quantity } from "@/lib/money";
import { getInvoiceDetail } from "@/services/invoices/queries";
import { isPrintFormat } from "@/validations/invoice-delivery";

export default async function InvoicePrintPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{format?:string;preview?:string}>}){const [{id},q]=await Promise.all([params,searchParams]);const invoice=await getInvoiceDetail(id);if(!invoice)notFound();const format=isPrintFormat(q.format)?q.format:"a4";const thermal=format==="80mm"||format==="58mm";const width=format==="a4"?"210mm":format==="a5"?"148mm":format==="80mm"?"80mm":"58mm";return <><PrintTrigger autoPrint={q.preview!=="1"}/><main className="mx-auto bg-white p-5 text-black" style={{width,minHeight:thermal?"auto":format==="a4"?"297mm":"210mm",fontFamily:"Arial, sans-serif",fontSize:thermal?"10px":"12px"}}><div className="flex justify-between gap-4"><div><h1 className="text-xl font-bold">{invoice.shop.name}</h1><p>{invoice.shop.address}</p><p>{[invoice.shop.city,invoice.shop.state,invoice.shop.postal_code].filter(Boolean).join(", ")}</p>{invoice.shop.gst_number&&<p>GSTIN: {invoice.shop.gst_number}</p>}{invoice.shop.mobile&&<p>Phone: {invoice.shop.mobile}</p>}</div><div className="text-right"><h2 className="text-lg font-bold">INVOICE</h2><p>No: {invoice.invoice_number}</p><p>Date: {new Date(invoice.invoice_date).toLocaleString("en-IN")}</p><p className="uppercase">{invoice.payment_status}</p></div></div><hr className="my-4"/><div className="grid grid-cols-2 gap-4"><div><strong>Billed To</strong><p>{invoice.customer?.name??"Walk-in Customer"}</p><p>{invoice.customer?.address}</p>{invoice.customer?.mobile&&<p>{invoice.customer.mobile}</p>}</div>{!thermal&&<div><strong>Payment</strong><p>Paid: {money(invoice.paid_amount)}</p><p>Due: {money(invoice.due_amount)}</p></div>}</div><hr className="my-4"/><table className="w-full border-collapse"><thead><tr className="border-b"><th className="py-2 text-left">Product</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Rate</th>{!thermal&&<><th className="py-2 text-right">Tax</th><th className="py-2 text-right">Discount</th></>}<th className="py-2 text-right">Total</th></tr></thead><tbody>{invoice.items.map(item=><tr key={item.id} className="border-b"><td className="py-2">{item.product_name}</td><td className="py-2 text-right">{quantity(item.quantity)}</td><td className="py-2 text-right">{money(item.selling_price)}</td>{!thermal&&<><td className="py-2 text-right">{money(item.tax_amount)}</td><td className="py-2 text-right">{money(item.discount_amount)}</td></>}<td className="py-2 text-right">{money(item.line_total)}</td></tr>)}</tbody></table><div className="ml-auto mt-5 max-w-xs space-y-1"><div className="flex justify-between"><span>Subtotal</span><span>{money(invoice.subtotal)}</span></div><div className="flex justify-between"><span>Discount</span><span>- {money(Number(invoice.item_discount)+Number(invoice.invoice_discount))}</span></div><div className="flex justify-between"><span>Tax</span><span>{money(invoice.tax_amount)}</span></div><div className="flex justify-between"><span>Round Off</span><span>{money(invoice.round_off)}</span></div><div className="mt-2 flex justify-between border-t pt-2 text-base font-bold"><span>Total</span><span>{money(invoice.total_amount)}</span></div></div>{invoice.payments.length>0&&<div className="mt-5"><strong>Payment Details</strong>{invoice.payments.map(p=><p key={p.id} className="mt-1">{p.payment_method.toUpperCase()} — {money(p.amount)} {p.reference_number?`(${p.reference_number})`:""}</p>)}</div>}<p className="mt-8 text-center text-xs">Thank you for your business.</p></main><style>{`@media print { @page { size: ${format==="a4"?"A4":format==="a5"?"A5":format==="80mm"?"80mm auto":"58mm auto"}; margin: 0; } html,body{background:white!important;} }`}</style></>}

```

### NEW FILE: `src/app/invoices/[id]/pdf/route.ts`

Authenticated PDF download route.

File: src/app/invoices/[id]/pdf/route.ts

```ts
import { NextRequest } from "next/server";
import { createInvoicePdf } from "@/lib/invoices/pdf";
import { getInvoiceDetail } from "@/services/invoices/queries";
import { isPrintFormat } from "@/validations/invoice-delivery";

export async function GET(request: NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;const invoice=await getInvoiceDetail(id);if(!invoice)return new Response("Invoice not found",{status:404});const raw=request.nextUrl.searchParams.get("format");const format=isPrintFormat(raw)?raw:"a4";try{const pdf=createInvoicePdf(invoice,format);return new Response(pdf,{headers:{"Content-Type":"application/pdf","Content-Disposition":`attachment; filename="${invoice.invoice_number}-${format}.pdf"`,"Cache-Control":"private, no-store"}})}catch(error){console.error("Invoice PDF generation failed",error);return new Response("Unable to generate PDF",{status:500})}}

```

### NEW FILE: `src/app/invoice-share/[id]/page.tsx`

Public token-protected customer invoice link.

File: src/app/invoice-share/[id]/page.tsx

```tsx
import { notFound } from "next/navigation";
import { Download, ShieldCheck } from "lucide-react";
import { money, quantity } from "@/lib/money";
import { getSharedInvoice } from "@/services/invoices/queries";

export default async function SharedInvoicePage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{token?:string}>}){const [{id},q]=await Promise.all([params,searchParams]);if(!q.token)notFound();const shared=await getSharedInvoice(id,q.token);if(!shared)notFound();const invoice=shared.invoice;return <main className="min-h-screen bg-slate-100 p-3 text-slate-900 sm:p-6"><div className="mx-auto max-w-4xl rounded-2xl bg-white p-4 shadow-xl sm:p-8"><div className="mb-5 flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-start sm:justify-between"><div><div className="text-lg font-bold">Billnivo</div><h1 className="mt-2 text-2xl font-bold">Invoice {invoice.invoice_number}</h1><p className="mt-1 text-xs text-slate-500">{invoice.shop.name} · {new Date(invoice.invoice_date).toLocaleString("en-IN")}</p></div><div className="flex flex-wrap gap-2"><span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700"><ShieldCheck className="size-3.5"/>Secure shared invoice</span><a href={`/invoice-share/${id}/pdf?token=${encodeURIComponent(q.token)}&format=a4`} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white"><Download className="size-3.5"/>Download PDF</a></div></div><div className="grid gap-4 sm:grid-cols-2"><div><h2 className="text-xs font-semibold uppercase text-slate-400">Shop</h2><p className="mt-2 font-semibold">{invoice.shop.name}</p><p className="text-xs text-slate-500">{invoice.shop.address}</p><p className="text-xs text-slate-500">{[invoice.shop.city,invoice.shop.state,invoice.shop.postal_code].filter(Boolean).join(", ")}</p></div><div><h2 className="text-xs font-semibold uppercase text-slate-400">Customer</h2><p className="mt-2 font-semibold">{invoice.customer?.name??"Walk-in Customer"}</p><p className="text-xs text-slate-500">{invoice.customer?.mobile}</p><p className="text-xs text-slate-500">{invoice.customer?.address}</p></div></div><div className="mt-6 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs text-slate-500"><tr><th className="p-2">Product</th><th className="p-2 text-right">Qty</th><th className="p-2 text-right">Rate</th><th className="p-2 text-right">Discount</th><th className="p-2 text-right">Tax</th><th className="p-2 text-right">Total</th></tr></thead><tbody className="divide-y">{invoice.items.map(item=><tr key={item.id}><td className="p-2 font-medium">{item.product_name}</td><td className="p-2 text-right">{quantity(item.quantity)}</td><td className="p-2 text-right">{money(item.selling_price)}</td><td className="p-2 text-right">{money(item.discount_amount)}</td><td className="p-2 text-right">{money(item.tax_amount)}</td><td className="p-2 text-right font-semibold">{money(item.line_total)}</td></tr>)}</tbody></table></div><div className="ml-auto mt-6 max-w-sm space-y-2 text-sm"><div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span>{money(invoice.subtotal)}</span></div><div className="flex justify-between"><span className="text-slate-500">Discount</span><span>- {money(Number(invoice.item_discount)+Number(invoice.invoice_discount))}</span></div><div className="flex justify-between"><span className="text-slate-500">Tax</span><span>{money(invoice.tax_amount)}</span></div><div className="flex justify-between border-t pt-3 text-lg font-bold"><span>Grand Total</span><span>{money(invoice.total_amount)}</span></div><div className="flex justify-between text-emerald-600"><span>Paid</span><span>{money(invoice.paid_amount)}</span></div><div className="flex justify-between text-rose-500"><span>Outstanding</span><span>{money(invoice.due_amount)}</span></div></div><p className="mt-8 text-center text-[10px] text-slate-400">This secure link expires {new Date(shared.expiresAt).toLocaleString("en-IN")}.</p></div></main>}

```

### NEW FILE: `src/app/invoice-share/[id]/pdf/route.ts`

Public token-protected PDF used by shared links and WhatsApp document messages.

File: src/app/invoice-share/[id]/pdf/route.ts

```ts
import { NextRequest } from "next/server";
import { createInvoicePdf } from "@/lib/invoices/pdf";
import { getSharedInvoice } from "@/services/invoices/queries";
import { isPrintFormat } from "@/validations/invoice-delivery";

export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;const token=request.nextUrl.searchParams.get("token");if(!token)return new Response("Missing token",{status:401});const shared=await getSharedInvoice(id,token);if(!shared)return new Response("Invalid or expired invoice link",{status:404});const raw=request.nextUrl.searchParams.get("format");const format=isPrintFormat(raw)?raw:"a4";try{const pdf=createInvoicePdf(shared.invoice,format);return new Response(pdf,{headers:{"Content-Type":"application/pdf","Content-Disposition":`inline; filename="${shared.invoice.invoice_number}.pdf"`,"Cache-Control":"private, no-store"}})}catch(error){console.error("Shared invoice PDF failed",error);return new Response("Unable to generate PDF",{status:500})}}

```

### UPDATE FILE: `src/components/layout/sidebar.tsx`

Adds Invoices navigation and connects already-created POS/Customer routes without changing the shell.

File: src/components/layout/sidebar.tsx

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Boxes,
  CircleDollarSign,
  Contact,
  CreditCard,
  FileBarChart,
  FileText,
  Gauge,
  HandCoins,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  X,
} from "lucide-react";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";
import { cn } from "@/lib/utils";

const navigation = [
  { label: "Dashboard", icon: Gauge, href: "#" },
  { label: "Sales / POS", icon: ShoppingCart, href: "/sales/pos" },
  { label: "Products", icon: Package, href: "/products" },
  { label: "Purchases", icon: Receipt, href: "/purchases" },
  { label: "Inventory", icon: Boxes, href: "/inventory" },
  { label: "Customers", icon: Contact, href: "/customers" },
  { label: "Suppliers", icon: Truck, href: "/suppliers" },
  { label: "Invoices", icon: FileText, href: "/invoices" },
  { label: "Payments", icon: CreditCard, href: "/payments" },
  { label: "Expenses", icon: HandCoins, href: "#" },
  { label: "Profit & Loss", icon: BarChart3, href: "#" },
  { label: "Reports", icon: FileBarChart, href: "#" },
  { label: "Users", icon: Users, href: "/" },
  { label: "Settings", icon: Settings, href: "#" },
];

export function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const pathname = usePathname();

  return (
    <>
      {mobileOpen && <button className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" onClick={onClose} aria-label="Close navigation" />}
      <aside className={cn("fixed inset-y-0 left-0 z-50 flex w-[142px] flex-col border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-[#071521] lg:translate-x-0", mobileOpen ? "translate-x-0" : "-translate-x-full")}>
        <div className="flex h-14 items-center justify-between px-5"><Link href="/"><BillnivoLogo /></Link><button className="lg:hidden" onClick={onClose} aria-label="Close sidebar"><X className="size-4" /></button></div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = item.href !== "#" && (pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`)));
            return (
              <Link href={item.href} key={item.label} onClick={onClose} className={cn("flex h-8 items-center gap-2.5 rounded-md px-3 text-[11px] font-medium transition", active ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white")}>
                <Icon className="size-3.5" /><span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="m-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800"><div className="flex gap-2"><CircleDollarSign className="size-4 text-indigo-500" /><div><p className="text-[10px] font-semibold text-slate-700 dark:text-slate-200">Need Help?</p><p className="mt-0.5 text-[9px] text-slate-400">We&apos;re here for you</p></div></div><button type="button" className="mt-3 h-8 w-full rounded-md border border-slate-200 text-[10px] font-medium text-indigo-600 dark:border-slate-700 dark:text-indigo-400">Contact Support</button></div>
      </aside>
    </>
  );
}

```
## 10. Exact path before every code block

Every implementation code block above is preceded by its exact Billnivo project path and is marked as either **NEW FILE** or **UPDATE FILE**.
## 11. Supabase SELECT logic

The invoice list calls `billnivo_invoice_delivery_list` with the server-resolved `shop_id`; search, status/date filters and pagination execute in PostgreSQL. Invoice details use authenticated server-side Supabase reads restricted with `.eq("shop_id", shopId)` and then load the related shop/cashier. The public invoice-share route does not bypass security with a service-role key: it calls a narrow `SECURITY DEFINER` RPC that returns one invoice only after validating an unguessable, expiring token hash.
## 12. Supabase INSERT logic

WhatsApp/print/PDF/share actions append audit records to the existing `invoice_deliveries` table. WhatsApp inserts a `processing` record first; the provider response then updates it to `sent` or `failed`. Secure share tokens are generated in the Next.js server action, but only a SHA-256 hash is stored in PostgreSQL.
## 13. Supabase UPDATE logic

This module does not modify invoice accounting values. The only updates are delivery-state transitions (`processing → sent/failed`) scoped to the authenticated shop. Invoice totals, items, payments and stock remain owned by the POS/payment modules.
## 14. DELETE/archive logic

Invoice and delivery audit history is not hard-deleted by this module. Historical accounting records must remain intact. Cancel/refund behavior belongs to the appropriate invoice/payment workflow rather than invoice sharing.
## 15. Search/filter/pagination logic

The list search is debounced in the client filter component, then reflected in URL search parameters. The Server Component executes the PostgreSQL RPC with invoice number/customer name/customer mobile search, payment status, invoice status, date range, offset and limit. No complete invoice table is downloaded to the browser.
## 16. Authentication and shop_id isolation

`requireInvoiceContext()` calls Supabase Auth, resolves the active `shop_users` record, returns its `shop_id/branch_id/role`, and checks permissions. Browser-provided shop IDs are never trusted. The list/detail/delivery operations are scoped again at query/RPC/RLS level.
## 17. Required RLS policies

Authenticated users receive read access only when an active `shop_users` row exists for the same shop. Delivery insert/update is restricted to owner/admin/manager/cashier/accountant. The public share function is deliberately narrow and token-gated; it does not grant anonymous table access.
## DATABASE CHANGES REQUIRED

The existing schema can store delivery history, but it has no place for a secure expiring invoice-share token or the link/PDF options shown in the UI. Therefore the migration adds four columns to the existing `invoice_deliveries` table (`share_token_hash`, `share_expires_at`, `document_included`, `link_included`), plus indexes, RLS and the two RPCs. It does **not** create a duplicate invoice or delivery table.

File: supabase/migrations/20260811_invoice_delivery_sharing.sql

```sql
-- Billnivo Invoice Delivery & Sharing
-- Requires pgcrypto (already enabled by the base Billnivo schema).

alter table public.invoice_deliveries
  add column if not exists share_token_hash text,
  add column if not exists share_expires_at timestamptz,
  add column if not exists document_included boolean not null default false,
  add column if not exists link_included boolean not null default false;

create index if not exists invoices_shop_date_idx
  on public.invoices(shop_id, invoice_date desc);
create index if not exists invoices_shop_payment_status_idx
  on public.invoices(shop_id, payment_status, invoice_date desc);
create index if not exists invoice_deliveries_shop_invoice_date_idx
  on public.invoice_deliveries(shop_id, invoice_id, created_at desc);
create index if not exists invoice_deliveries_share_hash_idx
  on public.invoice_deliveries(invoice_id, share_token_hash)
  where share_token_hash is not null;
create index if not exists customers_name_trgm_idx
  on public.customers using gin (name gin_trgm_ops);
create index if not exists customers_mobile_trgm_idx
  on public.customers using gin (mobile gin_trgm_ops);

alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.invoice_deliveries enable row level security;

-- Add module-local policies. Existing compatible policies may remain; PostgreSQL
-- permissive policies are OR-combined.
drop policy if exists invoice_delivery_invoices_select on public.invoices;
create policy invoice_delivery_invoices_select on public.invoices
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.shop_id = invoices.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
));

drop policy if exists invoice_delivery_items_select on public.invoice_items;
create policy invoice_delivery_items_select on public.invoice_items
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.shop_id = invoice_items.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
));

drop policy if exists invoice_delivery_payments_select on public.payments;
create policy invoice_delivery_payments_select on public.payments
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.shop_id = payments.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
));

drop policy if exists invoice_delivery_history_select on public.invoice_deliveries;
create policy invoice_delivery_history_select on public.invoice_deliveries
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.shop_id = invoice_deliveries.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
));

drop policy if exists invoice_delivery_history_insert on public.invoice_deliveries;
create policy invoice_delivery_history_insert on public.invoice_deliveries
for insert to authenticated
with check (exists (
  select 1 from public.shop_users su
  where su.shop_id = invoice_deliveries.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
    and su.role in ('owner','admin','manager','cashier','accountant')
));

drop policy if exists invoice_delivery_history_update on public.invoice_deliveries;
create policy invoice_delivery_history_update on public.invoice_deliveries
for update to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.shop_id = invoice_deliveries.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
    and su.role in ('owner','admin','manager','cashier','accountant')
))
with check (exists (
  select 1 from public.shop_users su
  where su.shop_id = invoice_deliveries.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
    and su.role in ('owner','admin','manager','cashier','accountant')
));

create or replace function public.billnivo_invoice_delivery_list(
  p_shop_id uuid,
  p_search text default null,
  p_payment_status text default 'all',
  p_status text default 'all',
  p_date_from date default null,
  p_date_to date default null,
  p_offset integer default 0,
  p_limit integer default 20
)
returns table (
  id uuid,
  invoice_number varchar,
  invoice_date timestamptz,
  customer_id uuid,
  customer_name varchar,
  customer_mobile varchar,
  total_amount numeric,
  paid_amount numeric,
  due_amount numeric,
  payment_status varchar,
  status varchar,
  item_count bigint,
  delivery_count bigint,
  last_delivery_status varchar,
  total_count bigint
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.shop_users su
    where su.shop_id = p_shop_id
      and su.user_id = auth.uid()
      and su.is_active = true
      and su.role in ('owner','admin','manager','cashier','accountant')
  ) then
    raise exception 'permission denied';
  end if;

  return query
  select
    i.id,
    i.invoice_number,
    i.invoice_date,
    i.customer_id,
    c.name as customer_name,
    c.mobile as customer_mobile,
    i.total_amount,
    i.paid_amount,
    i.due_amount,
    i.payment_status,
    i.status,
    (select count(*) from public.invoice_items ii where ii.invoice_id = i.id) as item_count,
    (select count(*) from public.invoice_deliveries d where d.invoice_id = i.id) as delivery_count,
    (select d.status from public.invoice_deliveries d where d.invoice_id = i.id order by d.created_at desc limit 1) as last_delivery_status,
    count(*) over() as total_count
  from public.invoices i
  left join public.customers c on c.id = i.customer_id and c.shop_id = i.shop_id
  where i.shop_id = p_shop_id
    and (
      coalesce(trim(p_search),'') = ''
      or i.invoice_number ilike '%' || trim(p_search) || '%'
      or c.name ilike '%' || trim(p_search) || '%'
      or c.mobile ilike '%' || trim(p_search) || '%'
    )
    and (p_payment_status = 'all' or i.payment_status = p_payment_status)
    and (p_status = 'all' or i.status = p_status)
    and (p_date_from is null or i.invoice_date >= p_date_from::timestamptz)
    and (p_date_to is null or i.invoice_date < (p_date_to + 1)::timestamptz)
  order by i.invoice_date desc, i.created_at desc
  offset greatest(p_offset,0)
  limit least(greatest(p_limit,1),100);
end;
$$;

grant execute on function public.billnivo_invoice_delivery_list(uuid,text,text,text,date,date,integer,integer) to authenticated;

-- Public invoice access is available only through an unguessable, expiring token.
-- The token itself is never stored; only SHA-256(token) is persisted.
create or replace function public.billnivo_public_shared_invoice(
  p_invoice_id uuid,
  p_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_delivery public.invoice_deliveries%rowtype;
  v_invoice public.invoices%rowtype;
  v_result jsonb;
begin
  if coalesce(length(p_token),0) < 32 then
    return null;
  end if;

  select d.* into v_delivery
  from public.invoice_deliveries d
  where d.invoice_id = p_invoice_id
    and d.share_token_hash = encode(digest(p_token, 'sha256'), 'hex')
    and d.share_expires_at > now()
    and d.status in ('processing','sent','delivered')
  order by d.created_at desc
  limit 1;

  if not found then
    return null;
  end if;

  select i.* into v_invoice
  from public.invoices i
  where i.id = p_invoice_id
    and i.shop_id = v_delivery.shop_id
    and i.status <> 'cancelled';

  if not found then
    return null;
  end if;

  select jsonb_build_object(
    'expiresAt', v_delivery.share_expires_at,
    'invoice', jsonb_build_object(
      'id', v_invoice.id,
      'shop_id', v_invoice.shop_id,
      'branch_id', v_invoice.branch_id,
      'customer_id', v_invoice.customer_id,
      'invoice_number', v_invoice.invoice_number,
      'invoice_date', v_invoice.invoice_date,
      'subtotal', v_invoice.subtotal,
      'item_discount', v_invoice.item_discount,
      'invoice_discount', v_invoice.invoice_discount,
      'tax_amount', v_invoice.tax_amount,
      'round_off', v_invoice.round_off,
      'total_amount', v_invoice.total_amount,
      'paid_amount', v_invoice.paid_amount,
      'due_amount', v_invoice.due_amount,
      'payment_status', v_invoice.payment_status,
      'status', v_invoice.status,
      'notes', v_invoice.notes,
      'created_by', null,
      'created_at', v_invoice.created_at,
      'updated_at', v_invoice.updated_at,
      'shop', (
        select jsonb_build_object(
          'name', s.name,
          'owner_name', s.owner_name,
          'mobile', s.mobile,
          'email', s.email,
          'gst_number', s.gst_number,
          'tax_number', s.tax_number,
          'address', s.address,
          'city', s.city,
          'state', s.state,
          'country', s.country,
          'postal_code', s.postal_code,
          'currency', s.currency,
          'logo_url', s.logo_url
        ) from public.shops s where s.id = v_invoice.shop_id
      ),
      'branch', (
        select case when b.id is null then null else jsonb_build_object(
          'name', b.name,
          'code', b.code,
          'mobile', b.mobile,
          'email', b.email,
          'address', b.address,
          'city', b.city,
          'state', b.state,
          'postal_code', b.postal_code
        ) end from public.branches b where b.id = v_invoice.branch_id
      ),
      'customer', (
        select case when c.id is null then null else jsonb_build_object(
          'name', c.name,
          'mobile', c.mobile,
          'email', c.email,
          'gst_number', c.gst_number,
          'tax_number', c.tax_number,
          'address', c.address
        ) end from public.customers c where c.id = v_invoice.customer_id
      ),
      'cashier', null,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', ii.id,
          'product_id', ii.product_id,
          'product_name', ii.product_name,
          'sku', ii.sku,
          'quantity', ii.quantity,
          'cost_price', 0,
          'selling_price', ii.selling_price,
          'discount_amount', ii.discount_amount,
          'tax_rate', ii.tax_rate,
          'tax_amount', ii.tax_amount,
          'line_total', ii.line_total
        ) order by ii.created_at, ii.id)
        from public.invoice_items ii where ii.invoice_id = v_invoice.id
      ), '[]'::jsonb),
      'payments', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id,
          'payment_number', p.payment_number,
          'payment_method', p.payment_method,
          'amount', p.amount,
          'reference_number', p.reference_number,
          'status', p.status,
          'payment_date', p.payment_date
        ) order by p.payment_date, p.id)
        from public.payments p where p.invoice_id = v_invoice.id
      ), '[]'::jsonb),
      'deliveries', '[]'::jsonb
    )
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.billnivo_public_shared_invoice(uuid,text) to anon, authenticated;

```
## 18. How to run/test the module

1. Apply `supabase/migrations/20260811_invoice_delivery_sharing.sql`.
2. Confirm the existing Supabase URL/publishable-key variables.
3. Set `NEXT_PUBLIC_APP_URL` to the externally reachable Billnivo origin.
4. For real WhatsApp delivery, configure the three server-only WhatsApp Business Cloud API variables.
5. Start the existing Billnivo project (`npm run dev`).
6. Sign in and open `/invoices`.
7. Open an invoice, test each print size, download PDF, create/copy a secure link, and send WhatsApp.
8. Open the secure link in a signed-out/incognito browser and verify it expires/rejects invalid tokens.
9. Verify another shop cannot open the authenticated invoice UUID.

**Printing limitation:** browsers can confirm that Billnivo opened the print dialog, but they do not provide reliable cross-browser confirmation that a physical printer successfully produced paper. True printer-job success/failure requires a native print bridge or print-server integration. Billnivo therefore records “print initiated/opened” and handles page/popup errors accurately rather than claiming physical print success.
## 19. CRUD / delivery testing checklist

- [ ] Unauthenticated `/invoices` redirects to login.
- [ ] Shop A cannot view Shop B invoice UUIDs.
- [ ] Invoice list uses real invoices.
- [ ] Invoice number search works in PostgreSQL.
- [ ] Customer name/mobile search works in PostgreSQL.
- [ ] Payment-status filter works.
- [ ] Invoice-status filter works.
- [ ] Date filtering works.
- [ ] Pagination does not download all invoices.
- [ ] Empty state displays correctly.
- [ ] Invoice detail shows real shop/customer/items/payments.
- [ ] A4 print preview works.
- [ ] A5 print preview works.
- [ ] 80mm thermal preview works.
- [ ] 58mm thermal preview works.
- [ ] PDF downloads as `application/pdf`.
- [ ] PDF generation failures return a user-safe error.
- [ ] Secure invoice links contain no raw `shop_id` trust mechanism.
- [ ] Invalid/expired secure tokens fail.
- [ ] Copy Invoice Link works.
- [ ] WhatsApp validates invalid mobile numbers.
- [ ] WhatsApp button disables while sending.
- [ ] Provider failure produces a failed delivery record.
- [ ] Provider success stores provider message ID and sent timestamp.
- [ ] Re-send creates a new audited delivery attempt.
- [ ] Invoice Sent History displays real `invoice_deliveries`.
- [ ] No service-role key is exposed or required.
- [ ] No mock invoice/customer/payment data exists.
- [ ] Light theme remains compatible with Billnivo.
- [ ] Dark theme remains compatible with Billnivo.
- [ ] Invoice table scrolls safely on mobile.
- [ ] Dialogs fit tablet/mobile viewports.
- [ ] New TypeScript/TSX files pass parser/syntax verification.

### Final verification

The new Invoice Delivery TypeScript/TSX files were passed through the installed TypeScript parser with zero syntax diagnostics. A full project `tsc` remains blocked by two unrelated pre-existing source errors already present in the uploaded Billnivo project: `src/app/suppliers/9.ts` contains a merge-conflict marker and `src/components/purchases/purchase-table.tsx` contains existing syntax errors. This module does not modify those unrelated files.
