import { ArrowLeft, Boxes, IndianRupee, TrendingUp } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StockAdjustmentDrawer } from "@/components/inventory/stock-adjustment-drawer";
import { StockLedgerTable } from "@/components/inventory/stock-ledger-table";
import { StockStatusBadge } from "@/components/inventory/inventory-ui";
import { formatMoney, formatNumber } from "@/lib/format";
import { Card } from "@/components/ui/primitives";
import { getInventoryProduct, getStockLedger } from "@/services/inventory/queries";

export default async function InventoryProductPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  const [product, ledger] = await Promise.all([
    getInventoryProduct(productId),
    getStockLedger({ productId, page: 1, pageSize: 50 }),
  ]);

  if (!product) notFound();

  const overview = [
    { label: "Current Stock", value: `${formatNumber(product.current_stock)} ${product.unit_name ?? ""}`, icon: Boxes },
    { label: "Purchase Cost", value: formatMoney(product.purchase_price), icon: IndianRupee },
    { label: "Stock Investment", value: formatMoney(product.stock_investment), icon: IndianRupee },
    { label: "Selling Value", value: formatMoney(product.potential_sales_value), icon: TrendingUp },
    { label: "Reorder Level", value: `${formatNumber(product.minimum_stock)} ${product.unit_name ?? ""}`, icon: Boxes },
  ];

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1450px]">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400">
              <Link href="/inventory" className="hover:text-indigo-500">Inventory</Link><span>›</span><span>{product.name}</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative grid size-12 place-items-center overflow-hidden rounded-xl bg-slate-100 text-xs font-bold text-slate-400 dark:bg-slate-800">
                {product.image_url ? <Image src={product.image_url} alt="" fill sizes="48px" className="object-cover" /> : product.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2"><h1 className="text-lg font-semibold">{product.name}</h1><StockStatusBadge current={product.current_stock} minimum={product.minimum_stock} /></div>
                <p className="mt-1 text-[10px] text-slate-400">SKU: {product.sku || "—"}{product.category_name ? ` · ${product.category_name}` : ""}{product.brand_name ? ` · ${product.brand_name}` : ""}</p>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <Link href="/inventory" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><ArrowLeft className="size-3.5" /> Inventory</Link>
            <StockAdjustmentDrawer product={product} />
          </div>
        </div>

        <Card className="p-4 shadow-sm">
          <h2 className="text-xs font-semibold">Stock Overview</h2>
          <div className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
            {overview.map((item) => {
              const Icon = item.icon;
              return <div key={item.label} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"><div className="flex items-center justify-between"><p className="text-[9px] text-slate-400">{item.label}</p><Icon className="size-3.5 text-indigo-500" /></div><p className="mt-1.5 text-sm font-semibold">{item.value}</p></div>;
            })}
          </div>
        </Card>

        <Card className="mt-3 overflow-hidden shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800"><div><h2 className="text-xs font-semibold">Stock Ledger</h2><p className="mt-0.5 text-[9px] text-slate-400">Latest {Math.min(ledger.count, 50)} stock movements</p></div><Link href={`/inventory/ledger?query=${encodeURIComponent(product.sku || product.name)}`} className="text-[10px] font-medium text-indigo-600 dark:text-indigo-300">View full ledger</Link></div>
          <StockLedgerTable entries={ledger.entries} />
        </Card>
      </div>
    </div>
  );
}
