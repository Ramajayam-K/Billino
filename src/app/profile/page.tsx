import {
  CalendarDays,
  KeyRound,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { ProfileSummary } from "@/components/profile/profile-summary";
import {
  ActiveBadge,
  DetailRow,
  formatProfileDate,
  ProfileCard,
  ProfileSectionTitle,
  RoleBadge,
} from "@/components/profile/profile-ui";
import { ChangePasswordDialog } from "@/components/profile/change-password-dialog";
import { ProfilePreferences } from "@/components/profile/profile-preferences";
import { getMyProfile } from "@/services/profile/queries";

export default async function ProfilePage() {
  const profile = await getMyProfile();

  if (!profile) {
    return (
      <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center p-5">
        <ProfileCard className="w-full max-w-lg p-7 text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300">
            <ShieldCheck className="size-6" />
          </div>

          <h1 className="mt-5 text-lg font-bold">Profile setup incomplete</h1>

          <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-slate-500 dark:text-slate-400">
            Your Billnivo user profile could not be found. Please contact your
            administrator.
          </p>
        </ProfileCard>
      </div>
    );
  }

  return (
    <div className="min-w-0 p-4 sm:p-5">
      <div className="mx-auto max-w-[1280px] space-y-4">
        <div>
          <h1 className="text-lg font-bold tracking-tight sm:text-xl">
            My Profile
          </h1>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Manage your personal information, account security and preferences.
          </p>
        </div>

        <ProfileSummary profile={profile} />

        <div className="grid gap-4 xl:grid-cols-3">
          <ProfileCard className="p-4">
            <ProfileSectionTitle title="Personal Information" />

            <DetailRow label="Full Name" value={profile.fullName} />
            <DetailRow label="Email Address" value={profile.email} />
            <DetailRow label="Mobile Number" value={profile.mobile || "Not added"} />

            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[9px] leading-5 text-slate-500 dark:border-slate-700 dark:bg-slate-950/30 dark:text-slate-400">
              Profile photo uses initials because avatar storage is not configured
              in the current project.
            </div>
          </ProfileCard>

          <ProfileCard className="p-4">
            <ProfileSectionTitle title="Work Information" />

            <DetailRow label="Shop" value={profile.shopName} />
            <DetailRow
              label="Branch"
              value={
                profile.branchCode
                  ? `${profile.branchName} (${profile.branchCode})`
                  : profile.branchName
              }
            />
            <DetailRow label="Role">
              <RoleBadge role={profile.role} />
            </DetailRow>
            <DetailRow label="Account Status">
              <ActiveBadge active={profile.isActive} />
            </DetailRow>
            <DetailRow
              label="User Since"
              value={formatProfileDate(profile.createdAt, false)}
            />
            <DetailRow
              label="Last Login"
              value={formatProfileDate(profile.lastLoginAt)}
            />

            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[9px] leading-5 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
              Contact your administrator to change your shop, branch or role.
            </div>
          </ProfileCard>

          <ProfileCard className="p-4">
            <ProfileSectionTitle title="Security" />

            <div className="mb-4 grid size-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
              <KeyRound className="size-4" />
            </div>

            <DetailRow label="Password" value="••••••••••••" />
            <DetailRow label="Account Email">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-3 text-slate-400" />
                {profile.email}
              </span>
            </DetailRow>
            <DetailRow label="Account Status">
              <ActiveBadge active={profile.isActive} />
            </DetailRow>

            <div className="mt-4">
              <ChangePasswordDialog email={profile.email} />
            </div>
          </ProfileCard>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
          <ProfileCard className="p-4">
            <ProfileSectionTitle title="Preferences" />
            <ProfilePreferences timezone={profile.shopTimezone} />
          </ProfileCard>

          <ProfileCard className="p-4">
            <ProfileSectionTitle title="Account Information" />

            <DetailRow label="User ID" value={profile.authUserId} />
            <DetailRow label="Role">
              <RoleBadge role={profile.role} />
            </DetailRow>
            <DetailRow label="Account Status">
              <ActiveBadge active={profile.isActive} />
            </DetailRow>
            <DetailRow
              label="Created Date"
              value={formatProfileDate(profile.createdAt)}
            />
            <DetailRow
              label="Last Login"
              value={formatProfileDate(profile.lastLoginAt)}
            />

            <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/30">
              <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
              <p className="text-[9px] leading-5 text-slate-500 dark:text-slate-400">
                Shop, branch, role and account status are managed by authorized
                Users & Permissions administrators.
              </p>
            </div>
          </ProfileCard>
        </div>
      </div>
    </div>
  );
}
