import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import { getViewer } from "@/lib/auth/viewer";
import { getOutputSettings, listOutputImages, listStaff } from "@/lib/data/settings";
import { cn } from "@/lib/utils";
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
      <nav aria-label="설정 구분" className="-mt-4 mb-8 flex gap-6 border-b">
        {TABS.map((tab) => (
          <TermLink
            key={tab.key}
            plain
            href={tab.href}
            aria-current={tab.key === current ? "page" : undefined}
            className={cn(
              "-mb-px flex h-11 items-center border-b-2 text-sm",
              tab.key === current
                ? "border-gold font-semibold"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </TermLink>
        ))}
      </nav>
      {current === "output" ? <OutputTab /> : <AccountsTab />}
    </div>
  );
}

async function OutputTab() {
  const [settings, images] = await Promise.all([getOutputSettings(), listOutputImages()]);
  return (
    <div className="flex flex-col gap-8">
      <OutputImages images={images} />
      <OutputForm settings={settings} />
    </div>
  );
}

async function AccountsTab() {
  const [staff, viewer] = await Promise.all([listStaff(), getViewer()]);
  return (
    <StaffAccounts staff={staff} canEdit={viewer.kind === "staff" && viewer.role === "admin"} />
  );
}
