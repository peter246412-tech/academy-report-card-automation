import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { listClasses, listStudents } from "@/lib/data/school";
import { todayInSeoul } from "@/lib/dates";
import { RosterImport } from "./roster-import";

export const metadata: Metadata = { title: "명단 붙여넣기" };

export default async function RosterImportPage() {
  const [students, classes] = await Promise.all([listStudents(), listClasses()]);
  return (
    <>
      <PageHeader title="명단 붙여넣기" back={{ href: "/students", label: "학생관리" }} />
      <RosterImport
        students={students}
        classes={classes.filter((item) => item.kind === "regular" && item.is_active)}
        today={todayInSeoul()}
      />
    </>
  );
}
