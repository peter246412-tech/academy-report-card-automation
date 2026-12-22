import type { Metadata } from "next";
import { TermLink } from "@/components/app/term-link";
import { listClasses, listStudents } from "@/lib/data/school";
import { todayInSeoul } from "@/lib/dates";
import { RosterImport } from "./roster-import";

export const metadata: Metadata = { title: "명단 붙여넣기" };

export default async function RosterImportPage() {
  const [students, classes] = await Promise.all([listStudents(), listClasses()]);
  return (
    <>
      <TermLink href="/students" className="text-sm">
        학생관리
      </TermLink>
      <h1 className="mt-1 text-xl font-semibold">명단 붙여넣기</h1>
      <RosterImport
        students={students}
        classes={classes.filter((item) => item.kind === "regular" && item.is_active)}
        today={todayInSeoul()}
      />
    </>
  );
}
