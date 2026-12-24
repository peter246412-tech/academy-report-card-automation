import type { Metadata } from "next";
import { BookLists } from "@/components/app/book-lists";
import { PageHeader } from "@/components/app/page-layout";
import { getRole } from "@/lib/auth/viewer";
import { can, permittedRoles } from "@/lib/config/staff";
import { getClassFormOptions } from "@/lib/data/school";
import { listBookNames } from "@/lib/data/textbooks";
import { ClassForm } from "../class-form";

export const metadata: Metadata = { title: "반 만들기" };

export default async function NewClassPage() {
  if (!can(await getRole(), "classes")) {
    return (
      <PageHeader
        title="반 만들기"
        description={`반 만들기는 ${permittedRoles("classes")} 계정만 할 수 있습니다.`}
        back={{ href: "/classes", label: "반 · 선생님 관리" }}
      />
    );
  }
  const [options, bookNames] = await Promise.all([getClassFormOptions(), listBookNames()]);
  return (
    <div className="max-w-3xl">
      <PageHeader title="반 만들기" back={{ href: "/classes", label: "반 · 선생님 관리" }} />
      <BookLists names={bookNames} />
      <ClassForm options={options} canEdit />
    </div>
  );
}
