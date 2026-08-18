import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, Mail, MapPin, Pencil, Phone } from "lucide-react";
import { ModuleButton, ModuleCard, PaymentStatusBadge } from "@/components/supplier-purchases/module-ui";
import { getSupplierById, getSupplierLedger, getSupplierPurchaseHistory } from "@/services/supplier-purchases/queries";
import { money } from "@/lib/money";

interface PageProps { params: Promise<{ id: string }> }

export default async function SupplierDetailPage({ params }: PageProps) {
  const { id } = await params;
  const [supplier, purchases, ledger] = await Promise.all([
    getSupplierById(id),
    getSupplierPurchaseHistory(id),
    getSupplierLedger(id),
  ]);
  if (!supplier) notFound();

  const purchaseTotal = purchases.reduce((sum, p) => sum + Number(p.total_amount || 0), 0);
  const paidTotal = purchases.reduce((sum, p) => sum + Number(p.paid_amount || 0), 0);
  const dueTotal = purchases.reduce((sum, p) => sum + Number(p.due_amount || 0), Number(supplier.opening_balance || 0));

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1450px] space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link href="/suppliers" className="mb-2 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-indigo-600"><ArrowLeft className="size-3.5"/>Back to Suppliers</Link>
            <h1 className="text-xl font-semibold">{supplier.name}</h1>
            <p className="mt-1 text-[11px] text-slate-400">Supplier profile, purchase history, payments and ledger.</p>
          </div>
          <Link href={`/suppliers/${id}/edit`}><ModuleButton><Pencil className="size-3.5"/>Edit Supplier</ModuleButton></Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[['Total Purchases', money(purchaseTotal)],['Amount Paid', money(paidTotal)],['Outstanding', money(dueTotal)],['Credit Days', `${supplier.credit_days} days`]].map(([label,value]) => (
            <ModuleCard key={label} className="p-4"><p className="text-[10px] text-slate-500">{label}</p><p className="mt-1 text-lg font-semibold">{value}</p></ModuleCard>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
          <ModuleCard className="p-4">
            <h2 className="text-xs font-semibold">Supplier Information</h2>
            <div className="mt-4 space-y-3 text-xs">
              <Info icon={Building2} label="Contact Person" value={supplier.contact_person || '—'} />
              <Info icon={Phone} label="Mobile" value={supplier.mobile || '—'} />
              <Info icon={Mail} label="Email" value={supplier.email || '—'} />
              <Info icon={MapPin} label="Address" value={supplier.address || '—'} />
              <div><p className="text-[9px] uppercase text-slate-400">GST / Tax</p><p className="mt-1">{supplier.gst_number || supplier.tax_number || '—'}</p></div>
              <div><p className="text-[9px] uppercase text-slate-400">Notes</p><p className="mt-1 whitespace-pre-wrap">{supplier.notes || '—'}</p></div>
            </div>
          </ModuleCard>

          <div className="space-y-4">
            <ModuleCard className="overflow-hidden">
              <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800"><h2 className="text-xs font-semibold">Purchase History</h2></div>
              {purchases.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-[10px]"><thead><tr className="border-b border-slate-200 dark:border-slate-800">{['Purchase','Date','Total','Paid','Due','Status'].map(h=><th key={h} className="px-3 py-3 text-left text-slate-500">{h}</th>)}</tr></thead><tbody>{purchases.map(p=><tr key={p.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800"><td className="px-3 py-3"><Link className="text-indigo-600 dark:text-indigo-400" href={`/purchases/${p.id}`}>{p.purchase_number}</Link></td><td className="px-3 py-3">{p.purchase_date}</td><td className="px-3 py-3">{money(p.total_amount)}</td><td className="px-3 py-3">{money(p.paid_amount)}</td><td className="px-3 py-3">{money(p.due_amount)}</td><td className="px-3 py-3"><PaymentStatusBadge status={p.payment_status}/></td></tr>)}</tbody></table></div> : <p className="p-6 text-center text-xs text-slate-400">No purchases for this supplier yet.</p>}
            </ModuleCard>

            <ModuleCard className="overflow-hidden">
              <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800"><h2 className="text-xs font-semibold">Supplier Ledger</h2></div>
              {ledger.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-[10px]"><thead><tr className="border-b border-slate-200 dark:border-slate-800">{['Date','Type','Reference','Debit','Credit','Balance','Notes'].map(h=><th key={h} className="px-3 py-3 text-left text-slate-500">{h}</th>)}</tr></thead><tbody>{ledger.map((row,index)=><tr key={`${row.reference_number ?? row.reference_id ?? "ledger"}-${index}`} className="border-b border-slate-100 last:border-0 dark:border-slate-800"><td className="px-3 py-3">{row.entry_date}</td><td className="px-3 py-3">{row.entry_type}</td><td className="px-3 py-3">{row.reference_number || '—'}</td><td className="px-3 py-3">{money(row.debit)}</td><td className="px-3 py-3">{money(row.credit)}</td><td className="px-3 py-3 font-medium">{money(row.running_balance)}</td><td className="px-3 py-3 text-slate-500">{row.notes || '—'}</td></tr>)}</tbody></table></div> : <p className="p-6 text-center text-xs text-slate-400">No ledger activity yet.</p>}
            </ModuleCard>
          </div>
        </div>
      </div>
    </div>
  );
}

function Info({ icon: Icon, label, value }: { icon: typeof Building2; label: string; value: string }) {
  return <div className="flex gap-2"><Icon className="mt-0.5 size-3.5 shrink-0 text-slate-400"/><div><p className="text-[9px] uppercase text-slate-400">{label}</p><p className="mt-0.5">{value}</p></div></div>;
}
