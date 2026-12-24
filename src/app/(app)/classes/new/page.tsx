import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { getRole } from "@/lib/auth/viewer";
import { can, permittedRoles } from "@/lib/config/staff";
import { getClassFormOptions } from "@/lib/data/school";
import { ClassForm } from "../class-form";

export const metadata: Metadata = { title: "반 추가" };

export default async function NewClassPage() {
  if (!can(await getRole(), "classes")) {
    return (
      <PageHeader
        title="반 추가"
        description={`반 추가는 ${permittedRoles("classes")} 계정만 할 수 있습니다.`}
        back={{ href: "/classes", label: "반 · 선생님 관리" }}
      />
    );
  }
  const options = await getClassFormOptions();
  return (
    <div className="max-w-3xl">
      <PageHeader title="반 추가" back={{ href: "/classes", label: "반 · 선생님 관리" }} />
      <ClassForm options={options} canEdit />
    </div>
  );
}
