import { CreditCard, FileText, Mail, MapPin, NotebookText, Phone, ReceiptText, UserRoundCheck, WalletCards } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/primitives";
import { CustomerAvatar, CustomerStatusBadge, formatDate, formatMoney } from "@/components/customers/customer-ui";
import { CustomerFormDrawer } from "@/components/customers/customer-form-drawer";
import { CustomerInvoicesTable, CustomerLedgerTable, CustomerPaymentsTable } from "@/components/customers/customer-history";
import { CustomerProfileActions } from "@/components/customers/customer-profile-actions";
import { ReceivePaymentDrawer } from "@/components/customers/receive-payment-drawer";
import { getCustomerInvoices, getCustomerLedger, getCustomerPayments, getCustomerProfile } from "@/services/customers/queries";

interface Props { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; edit?: string; receive?: string }> }

export default async function CustomerProfilePage({ params, searchParams }: Props) {
  const { id } = await params;
  const query = await searchParams;
  const tab = ["overview", "invoices", "payments", "ledger"].includes(query.tab ?? "") ? query.tab! : "overview";
  const [customer, invoices, payments, ledger] = await Promise.all([
    getCustomerProfile(id), getCustomerInvoices(id), getCustomerPayments(id), getCustomerLedger(id),
  ]);
  if (!customer) notFound();

  const tabs = [{ key: "overview", label: "Overview" }, { key: "invoices", label: `Invoices ${customer.invoice_count}` }, { key: "payments", label: `Payments ${payments.length}` }, { key: "ledger", label: "Ledger" }];
  const recentInvoices = invoices.slice(0, 5);
  const recentPayments = payments.slice(0, 5);

  return (
    <div className="mx-auto w-full max-w-[1540px] px-4 py-5 sm:px-6 lg:px-7">
      <div className="mb-3 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Customers <span className="mx-1">›</span> {customer.name}</div>
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex items-center gap-3"><CustomerAvatar name={customer.name} className="size-12 text-sm" /><div><div className="flex items-center gap-2"><h1 className="text-lg font-semibold">{customer.name}</h1><CustomerStatusBadge active={customer.is_active} /></div><div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-500">{customer.mobile && <span className="flex items-center gap-1"><Phone className="size-3" />{customer.mobile}</span>}{customer.email && <span className="flex items-center gap-1"><Mail className="size-3" />{customer.email}</span>}</div></div></div>
        <div className="flex flex-col gap-2 xl:items-end"><div className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-center dark:border-slate-800 dark:bg-slate-900/70"><p className="text-[9px] text-slate-400">Outstanding Balance</p><p className="mt-0.5 text-base font-bold text-rose-600">{formatMoney(customer.outstanding)}</p><p className="text-[8px] text-slate-400">On Credit</p></div><CustomerProfileActions customerId={customer.id} customerName={customer.name} mobile={customer.mobile} active={customer.is_active} /></div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{([
        { label: "Total Purchases", value: formatMoney(customer.total_purchases), note: `Across ${customer.invoice_count} invoices`, Icon: ReceiptText, tone: "text-indigo-600 bg-indigo-50 dark:bg-indigo-500/10" },
        { label: "Total Paid", value: formatMoney(customer.total_paid), note: "Received payments", Icon: WalletCards, tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10" },
        { label: "Outstanding", value: formatMoney(customer.outstanding), note: "Customer receivable", Icon: CreditCard, tone: "text-rose-600 bg-rose-50 dark:bg-rose-500/10" },
        { label: "Invoices", value: String(customer.invoice_count), note: "Total invoices", Icon: FileText, tone: "text-violet-600 bg-violet-50 dark:bg-violet-500/10" },
      ] satisfies Array<{ label: string; value: string; note: string; Icon: LucideIcon; tone: string }>).map(({ label, value, note, Icon, tone }) => <Card key={label} className="flex items-center gap-3 p-4"><span className={`grid size-9 place-items-center rounded-full ${tone}`}><Icon className="size-4" /></span><div><p className="text-[10px] text-slate-500">{label}</p><p className="mt-0.5 text-base font-semibold">{value}</p><p className="text-[9px] text-slate-400">{note}</p></div></Card>)}</div>

      <div className="mt-4 flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">{tabs.map((item) => <Link key={item.key} href={`/customers/${id}?tab=${item.key}`} className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-[10px] font-medium ${tab === item.key ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"}`}>{item.label}</Link>)}</div>

      {tab === "overview" && <div className="mt-4 grid gap-4 xl:grid-cols-[280px_1fr]">
        <Card className="p-4"><h2 className="text-xs font-semibold">Customer Information</h2><div className="mt-4 space-y-3 text-[10px]"><Info label="Full Name" value={customer.name} /><Info label="Mobile" value={customer.mobile || "—"} /><Info label="Email" value={customer.email || "—"} /><Info label="GST / Tax Number" value={[customer.gst_number, customer.tax_number].filter(Boolean).join(" / ") || "—"} /><Info label="Address" value={customer.address || "—"} icon={<MapPin className="size-3" />} /><Info label="Customer Since" value={formatDate(customer.created_at)} /><Info label="Credit Limit" value={formatMoney(customer.credit_limit)} /><Info label="Opening Balance" value={formatMoney(customer.opening_balance)} /></div></Card>
        <div className="grid gap-4 lg:grid-cols-2"><Card className="p-4"><div className="flex items-center gap-2"><NotebookText className="size-4 text-indigo-500" /><h2 className="text-xs font-semibold">Notes</h2></div><p className="mt-3 min-h-16 text-[10px] leading-5 text-slate-500">{customer.notes || "No customer notes."}</p><p className="mt-3 text-[9px] text-slate-400">Last updated {formatDate(customer.updated_at)}</p></Card><Card className="overflow-hidden"><div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold dark:border-slate-800">Recent Activity</div><div className="divide-y divide-slate-100 dark:divide-slate-800">{[...recentPayments.map((p) => ({ date: p.payment_date, label: "Payment received", amount: p.amount, type: "payment" })), ...recentInvoices.map((i) => ({ date: i.invoice_date, label: `Invoice ${i.invoice_number}`, amount: i.total_amount, type: "invoice" }))].sort((a,b)=>+new Date(b.date)-+new Date(a.date)).slice(0,6).map((entry, idx) => <div key={`${entry.label}-${idx}`} className="flex items-center justify-between px-4 py-3 text-[10px]"><span><span className={`mr-2 inline-block size-1.5 rounded-full ${entry.type === "payment" ? "bg-emerald-500" : "bg-indigo-500"}`} />{entry.label}<span className="ml-2 text-slate-400">{formatDate(entry.date)}</span></span><strong>{formatMoney(entry.amount)}</strong></div>)}</div></Card></div>
      </div>}
      {tab === "invoices" && <Card className="mt-4 overflow-hidden"><CustomerInvoicesTable invoices={invoices} /></Card>}
      {tab === "payments" && <Card className="mt-4 overflow-hidden"><CustomerPaymentsTable payments={payments} /></Card>}
      {tab === "ledger" && <Card className="mt-4 overflow-hidden"><CustomerLedgerTable entries={ledger} /></Card>}

      <CustomerFormDrawer open={query.edit === "1"} customer={customer} closeHref={`/customers/${id}`} />
      <ReceivePaymentDrawer open={query.receive === "1"} customerId={customer.id} outstanding={customer.outstanding} invoices={invoices} />
    </div>
  );
}

function Info({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return <div><p className="text-[9px] text-slate-400">{label}</p><p className="mt-0.5 flex items-start gap-1 font-medium text-slate-700 dark:text-slate-200">{icon}{value}</p></div>;
}
