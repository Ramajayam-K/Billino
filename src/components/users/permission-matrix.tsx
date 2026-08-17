"use client";

import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button, Switch } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { USER_PERMISSION_OPTIONS, permissionsForRole } from "@/validations/user-management";
import type { UserPermissionKey, UserPermissionValue, UserRole } from "@/types/user-management";

type Feature = "enabled" | "canView" | "canCreate" | "canUpdate" | "canDelete";

export function PermissionMatrix({
  initial,
  role,
  disabled = false,
  showSave = true,
  onChange,
  onSave,
}: {
  initial: UserPermissionValue[];
  role: UserRole;
  disabled?: boolean;
  showSave?: boolean;
  onChange?: (permissions: UserPermissionValue[]) => void;
  onSave?: (permissions: UserPermissionValue[]) => Promise<void>;
}) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const map = useMemo(() => new Map(values.map((v) => [v.key, v])), [values]);

  useEffect(() => { onChange?.(values); }, [values, onChange]);

  const setFeature = (key: UserPermissionKey, feature: Feature, checked: boolean) => setValues(USER_PERMISSION_OPTIONS.map((option) => {
    const old = map.get(option.key) ?? { key: option.key, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false };
    if (option.key !== key) return old;
    if (feature === "enabled") return checked ? { ...old, enabled: true, canView: true } : { ...old, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false };
    const next = { ...old, [feature]: checked };
    if (feature !== "canView" && checked) { next.enabled = true; next.canView = true; }
    if (feature === "canView" && !checked) { next.canCreate = false; next.canUpdate = false; next.canDelete = false; }
    next.enabled = next.canView || next.canCreate || next.canUpdate || next.canDelete;
    return next;
  }));

  const selectAll = (checked: boolean) => setValues(USER_PERMISSION_OPTIONS.map(({ key }) => ({ key, enabled: checked, canView: checked, canCreate: checked, canUpdate: checked, canDelete: checked })));
  const resetToRole = () => setValues(permissionsForRole(role));
  const save = async () => {
    if (!onSave) return;
    setSaving(true);
    try { await onSave(values); } finally { setSaving(false); }
  };

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={() => selectAll(true)}>Select All</Button>
        <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={() => selectAll(false)}>Clear All</Button>
        <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={resetToRole}><RotateCcw className="size-3.5"/>Reset to Role Default</Button>
      </div>
      <span className="text-[10px] text-slate-400">{USER_PERMISSION_OPTIONS.length} modules</span>
    </div>

    <div className="hidden overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 md:block">
      <table className="w-full text-left text-[10px]">
        <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900"><tr><th className="px-3 py-2.5">Module</th>{["Access","View","Create","Update","Delete"].map((x) => <th key={x} className="px-3 py-2.5 text-center">{x}</th>)}</tr></thead>
        <tbody>{USER_PERMISSION_OPTIONS.map(({ key, label }) => { const p = map.get(key) ?? { key, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false }; return <tr key={key} className="border-t border-slate-100 dark:border-slate-800"><td className="px-3 py-2.5 font-medium">{label}</td>{(["enabled","canView","canCreate","canUpdate","canDelete"] as Feature[]).map((feature) => <td key={feature} className="px-3 py-2 text-center"><Switch size="sm" checked={Boolean(p[feature])} disabled={disabled || (feature !== "enabled" && !p.enabled)} onCheckedChange={(value) => setFeature(key, feature, value)} label={`${label} ${feature}`} /></td>)}</tr>; })}</tbody>
      </table>
    </div>

    <div className="space-y-3 md:hidden">{USER_PERMISSION_OPTIONS.map(({ key, label }) => { const p = map.get(key) ?? { key, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false }; return <div key={key} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">{label}</h3><Switch size="sm" checked={p.enabled} disabled={disabled} onCheckedChange={(v) => setFeature(key, "enabled", v)} label={`${label} access`} /></div><div className="mt-3 space-y-2">{(["canView","canCreate","canUpdate","canDelete"] as Feature[]).map((feature) => <div key={feature} className="flex items-center justify-between text-xs text-slate-500"><span>{feature.replace("can", "")}</span><Switch size="sm" checked={Boolean(p[feature])} disabled={disabled || !p.enabled} onCheckedChange={(v) => setFeature(key, feature, v)} label={`${label} ${feature}`} /></div>)}</div></div>; })}</div>

    {showSave && !disabled && onSave ? <div className="flex justify-end"><Button type="button" loading={saving} onClick={save}>{saving ? "Saving permissions..." : "Save Permissions"}</Button></div> : null}
  </div>;
}
