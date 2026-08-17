import { ShopForm } from "@/components/shops/shop-form";
import { requireShopPermission } from "@/services/shops/auth";

export default async function AddShopPage() {
  await requireShopPermission("create");
  return <ShopForm />;
}
