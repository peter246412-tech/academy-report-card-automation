import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { Tabs } from "@/components/app/tabs";
import { ViewOnly } from "@/components/app/view-only";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import {
  getOutputSettings,
  listOutputImages,
  listStaff,
  listStaffRequests,
} from "@/lib/data/settings";
import { OutputForm } from "./output-form";
import { OutputImages } from "./output-images";
import { StaffAccounts } from "./staff-accounts";

export const metadata: Metadata = { title: "설정" };

const TABS = [
  { key: "output", href: "/settings", label: "출력" },
  { key: "accounts", href: "/settings?tab=accounts", label: "계정·권한" },
] as const;

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const current = (await searchParams).tab === "accounts" ? "accounts" : "output";
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="설정"
        actions={
          <form action={signOut}>
            <Button type="submit" variant="outline">
              로그아웃
            </Button>
          </form>
        }
      />
      <Tabs
        label="설정 구분"
        tabs={TABS.map((tab) => ({ ...tab, current: tab.key === current }))}
      />
      {current === "output" ? <OutputTab /> : <AccountsTab />}
    </div>
  );
}

async function OutputTab() {
  const [settings, images, role] = await Promise.all([
    getOutputSettings(),
    listOutputImages(),
    getRole(),
  ]);
  const canEdit = can(role, "settings");
  return (
    <div className="flex flex-col gap-8">
      {!canEdit && (
        <div className="-mb-5">
          <ViewOnly permission="settings" what="출력 설정은" />
        </div>
      )}
      <OutputForm settings={settings} canEdit={canEdit} />
      <OutputImages images={images} canEdit={canEdit} />
    </div>
  );
}

async function AccountsTab() {
  const canEdit = can(await getRole(), "staff");
  const [staff, requests] = await Promise.all([listStaff(), canEdit ? listStaffRequests() : []]);
  return <StaffAccounts staff={staff} requests={requests} canEdit={canEdit} />;
}
