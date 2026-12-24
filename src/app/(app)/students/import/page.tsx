import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { getRole } from "@/lib/auth/viewer";
import { can, permittedRoles } from "@/lib/config/staff";
import { listClasses, listStudents } from "@/lib/data/school";
import { todayInSeoul } from "@/lib/dates";
import { RosterImport } from "./roster-import";

export const metadata: Metadata = { title: "명단 붙여넣기" };

export default async function RosterImportPage() {
  const role = await getRole();
  if (!can(role, "students")) {
    return (
      <PageHeader
        title="명단 붙여넣기"
        description={`학생 등록은 ${permittedRoles("students")} 계정만 할 수 있습니다.`}
        back={{ href: "/students", label: "학생관리" }}
      />
    );
  }
  const [students, classes] = await Promise.all([listStudents(), listClasses()]);
  return (
    <>
      <PageHeader title="명단 붙여넣기" back={{ href: "/students", label: "학생관리" }} />
      <RosterImport
        students={students}
        classes={classes.filter((item) => item.kind === "regular" && item.is_active)}
        canAddClass={can(role, "classes")}
        today={todayInSeoul()}
      />
    </>
  );
}
