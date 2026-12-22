import type { Metadata } from "next";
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
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">학생관리</h1>
        <TermLink plain href="/students/import" className={buttonVariants({ variant: "outline" })}>
          명단 붙여넣기
        </TermLink>
        <NewStudentDialog classes={classes} students={students} today={todayInSeoul()} />
      </div>
      <StudentTable students={students} classes={classes} />
    </>
  );
}
