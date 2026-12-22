import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { buttonVariants } from "@/components/ui/button";
import { listClasses, listStudents } from "@/lib/data/school";
import { todayInSeoul } from "@/lib/dates";
import { NewStudentDialog } from "./new-student-dialog";
import { StudentTable } from "./student-table";

export const metadata: Metadata = { title: "학생관리" };

export default async function StudentsPage() {
  const [students, classes] = await Promise.all([listStudents(), listClasses()]);

  return (
    <>
      <PageHeader
        title="학생관리"
        actions={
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
        }
      />
      <StudentTable students={students} classes={classes} />
    </>
  );
}
