"use client";

import { PermissionMatrix } from "@/components/users/permission-matrix";
import { useBillnivo } from "@/providers/billnivo-provider";
import { saveUserPermissionsAction } from "@/services/users/mutations";
import type { ManagedUser } from "@/types/user-management";

export function PermissionsEditor({ user, disabled }: { user: ManagedUser; disabled?: boolean }) {
  const { addToast } = useBillnivo();
  return <PermissionMatrix initial={user.permissions} role={user.role} disabled={disabled} onSave={async (permissions) => {
    const result = await saveUserPermissionsAction(user.id, user.shopId, permissions);
    if (!result.ok) { addToast("Unable to update permissions", "error", result.message); throw new Error(result.message); }
    addToast(result.message, "success");
  }}/>;
}
