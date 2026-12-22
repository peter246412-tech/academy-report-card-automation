import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { buttonVariants } from "@/components/ui/button";
import { CLASS_KIND_LABELS, CLASS_KINDS } from "@/lib/config/school";
import { listClasses, listTeachers } from "@/lib/data/school";
import { formatDate } from "@/lib/dates";
import { ClassTable } from "./class-table";
import { TeacherDialog } from "./teacher-dialog";

export const metadata: Metadata = { title: "반 · 선생님 관리" };

export default async function ClassesPage() {
  const [classes, teachers] = await Promise.all([listClasses(), listTeachers()]);
  const active = CLASS_KINDS.flatMap((kind) =>
    classes.filter((item) => item.is_active && item.kind === kind),
  );
  const closed = classes.filter((item) => !item.is_active);

  return (
    <>
      <PageHeader
        title="반 · 선생님 관리"
        actions={
          <>
            <TeacherDialog />
            <TermLink plain href="/classes/new" className={buttonVariants()}>
              반 추가
            </TermLink>
          </>
        }
      />
      <ClassTable classes={active} teachers={teachers} />

      {closed.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-sm font-medium">폐강한 반 {closed.length}개</summary>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {closed.map((item) => (
              <li key={item.id}>
                <TermLink href={`/classes/${item.id}`}>{item.name}</TermLink>{" "}
                <span className="text-muted-foreground">
                  {CLASS_KIND_LABELS[item.kind]} · {formatDate(item.closed_at)} 폐강
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
