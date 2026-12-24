import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { ViewOnly } from "@/components/app/view-only";
import { buttonVariants } from "@/components/ui/button";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listClasses, listStudents } from "@/lib/data/school";
import { todayInSeoul } from "@/lib/dates";
import { NewStudentDialog } from "./new-student-dialog";
import { StudentBoard } from "./student-board";

export const metadata: Metadata = { title: "학생관리" };

export default async function StudentsPage() {
  const [students, classes, role] = await Promise.all([listStudents(), listClasses(), getRole()]);
  const canEdit = can(role, "students");
  const today = todayInSeoul();

  return (
    <>
      <PageHeader
        title="학생관리"
        description={
          canEdit
            ? "칸을 고치면 저절로 저장되고 성적표에도 바로 반영돼요."
            : "정규반마다 학생을 모아 보여줘요."
        }
        actions={
          canEdit && (
            <>
              <TermLink
                plain
                href="/students/import"
                className={buttonVariants({ variant: "outline", size: "lg" })}
              >
                명단 붙여넣기
              </TermLink>
              <NewStudentDialog classes={classes} students={students} today={today} />
            </>
          )
        }
      />
      {!canEdit && <ViewOnly permission="students" what="학생 정보와 연락처, 반 배정은" />}
      <StudentBoard students={students} classes={classes} canEdit={canEdit} today={today} />
    </>
  );
}
