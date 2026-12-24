import type { Metadata } from "next";
import { MoreActions } from "@/components/app/more-actions";
import { PageHeader } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { ViewOnly } from "@/components/app/view-only";
import { buttonVariants } from "@/components/ui/button";
import { getRole } from "@/lib/auth/viewer";
import { CLASS_KIND_LABELS, CLASS_KINDS } from "@/lib/config/school";
import { can } from "@/lib/config/staff";
import { getClassFormOptions, listClasses, listTeachers } from "@/lib/data/school";
import { formatDate } from "@/lib/dates";
import { ClassOptionsDialog } from "./class-options-dialog";
import { ClassTable } from "./class-table";
import { TeacherDialog } from "./teacher-dialog";
import { TeacherList } from "./teacher-list";

export const metadata: Metadata = { title: "반 · 선생님 관리" };

export default async function ClassesPage() {
  const [classes, teachers, { days, timeSlots }, role] = await Promise.all([
    listClasses(),
    listTeachers(),
    getClassFormOptions(),
    getRole(),
  ]);
  const canEdit = can(role, "classes");
  const active = CLASS_KINDS.flatMap((kind) =>
    classes.filter((item) => item.is_active && item.kind === kind),
  );
  const closed = classes.filter((item) => !item.is_active);

  return (
    <>
      <PageHeader
        title="반 · 선생님 관리"
        description="반마다 담당을 정하고, 담당이 없는 반을 모아 볼 수 있어요."
        actions={
          canEdit && (
            <>
              <MoreActions>
                <ClassOptionsDialog
                  key={[...days, "/", ...timeSlots].join("\n")}
                  days={days}
                  timeSlots={timeSlots}
                />
              </MoreActions>
              <TeacherDialog />
              <TermLink plain href="/classes/new" className={buttonVariants({ size: "lg" })}>
                반 만들기
              </TermLink>
            </>
          )
        }
      />
      {!canEdit && <ViewOnly permission="classes" what="반과 담당은" />}
      <ClassTable classes={active} teachers={teachers} canEdit={canEdit} />
      <p className="mt-5 text-sm">
        반 이름을 누르면 학생 명단과 시간표를 볼 수 있습니다.
        {canEdit && " 담당을 바꿔도 이전 담당 기록은 남습니다."}
      </p>

      <div className="mt-9">
        <TeacherList teachers={teachers} classes={active} canEdit={canEdit} />
      </div>

      {closed.length > 0 && (
        <details className="mt-8">
          <summary className="flex min-h-11 w-fit cursor-pointer items-center rounded-lg border border-input bg-card px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
            폐강한 반 {closed.length}개 보기
          </summary>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {closed.map((item) => (
              <li key={item.id}>
                <TermLink href={`/classes/${item.id}`}>{item.name}</TermLink>{" "}
                <span>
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
