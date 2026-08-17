import { ShopProfileForm } from "@/components/shop-users/shop-profile-form";
import { UsersPanel } from "@/components/shop-users/users-panel";
import type {
  BranchOption,
  ShopProfileRecord,
  StaffListResult,
  StaffStats,
} from "@/types/shop-users";

export function ShopUserManagement({
  shop,
  branches,
  staff,
  stats,
  canManage,
  currentUserId,
}: {
  shop: ShopProfileRecord;
  branches: BranchOption[];
  staff: StaffListResult;
  stats: StaffStats;
  canManage: boolean;
  currentUserId: string;
}) {
  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] xl:grid-cols-[44%_56%]">
      <ShopProfileForm shop={shop} canEdit={canManage} />
      <UsersPanel list={staff} stats={stats} branches={branches} canManage={canManage} currentUserId={currentUserId} />
    </div>
  );
}
