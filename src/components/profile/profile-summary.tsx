"use client";

import {
  Building2,
  GitBranch,
  Mail,
  Pencil,
  Phone,
} from "lucide-react";
import { useState } from "react";
import { initials } from "@/lib/utils";
import { EditProfileDialog } from "@/components/profile/edit-profile-dialog";
import {
  ActiveBadge,
  ProfileCard,
  RoleBadge,
} from "@/components/profile/profile-ui";
import type { MyProfile } from "@/types/profile";

export function ProfileSummary({
  profile,
}: {
  profile: MyProfile;
}) {
  const [editOpen, setEditOpen] = useState(false);

  return (
    <>
      <ProfileCard className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-center gap-4">
            <div className="relative grid size-16 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-lg font-bold text-white shadow-lg shadow-indigo-500/15">
              {initials(profile.fullName)}
              <span className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full border-2 border-white bg-indigo-600 text-[8px] text-white dark:border-[#0b1d2b]">
                ✓
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-bold">
                  {profile.fullName}
                </h2>
                <RoleBadge role={profile.role} />
              </div>

              <div className="mt-2 space-y-1">
                <p className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                  <Mail className="size-3" />
                  <span className="truncate">{profile.email}</span>
                </p>

                <p className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                  <Phone className="size-3" />
                  {profile.mobile || "No mobile number"}
                </p>
              </div>
            </div>
          </div>

          <div className="grid min-w-0 flex-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3 lg:ml-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0 dark:border-slate-800">
            <SummaryInfo
              icon={Building2}
              label="Shop"
              value={profile.shopName}
            />
            <SummaryInfo
              icon={GitBranch}
              label="Branch"
              value={
                profile.branchCode
                  ? `${profile.branchName} (${profile.branchCode})`
                  : profile.branchName
              }
            />
            <div>
              <p className="text-[9px] text-slate-400">Status</p>
              <div className="mt-2">
                <ActiveBadge active={profile.isActive} />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-[10px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Pencil className="size-3.5" />
            Edit Profile
          </button>
        </div>
      </ProfileCard>

      <EditProfileDialog
        profile={profile}
        open={editOpen}
        onClose={() => setEditOpen(false)}
      />
    </>
  );
}

function SummaryInfo({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Building2;
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-[9px] text-slate-400">
        <Icon className="size-3" />
        {label}
      </p>
      <p className="mt-2 truncate text-[10px] font-medium">{value}</p>
    </div>
  );
}
