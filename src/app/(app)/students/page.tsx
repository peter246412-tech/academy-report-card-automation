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
import { StudentTable } from "./student-table";

export const metadata: Metadata = { title: "학생관리" };

export default async function StudentsPage() {
  const [students, classes, role] = await Promise.all([listStudents(), listClasses(), getRole()]);
  const canEdit = can(role, "students");

  return (
    <>
      <PageHeader
        title="학생관리"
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
              <NewStudentDialog classes={classes} students={students} today={todayInSeoul()} />
            </>
          )
        }
      />
      {!canEdit && <ViewOnly permission="students" what="학생 정보와 반 배정은" />}
      <StudentTable students={students} classes={classes} canEdit={canEdit} />
    </>
  );
}
