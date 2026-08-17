import { notFound } from "next/navigation";
import { ShopForm } from "@/components/shops/shop-form";
import { assertShopScope, requireShopPermission } from "@/services/shops/auth";
import { getShopById } from "@/services/shops/queries";

export default async function EditShopPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const context = await requireShopPermission("update");
  assertShopScope(context, id);
  const shop = await getShopById(id);
  if (!shop) notFound();
  return <ShopForm shop={shop} />;
}
