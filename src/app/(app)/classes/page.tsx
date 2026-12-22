import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { buttonVariants } from "@/components/ui/button";
import { CLASS_KIND_LABELS, CLASS_KINDS } from "@/lib/config/school";
import { getClassFormOptions, listClasses, listTeachers } from "@/lib/data/school";
import { formatDate } from "@/lib/dates";
import { ClassOptionsDialog } from "./class-options-dialog";
import { ClassTable } from "./class-table";
import { TeacherDialog } from "./teacher-dialog";

export const metadata: Metadata = { title: "반 · 선생님 관리" };

export default async function ClassesPage() {
  const [classes, teachers, { days, timeSlots }] = await Promise.all([
    listClasses(),
    listTeachers(),
    getClassFormOptions(),
  ]);
  const active = CLASS_KINDS.flatMap((kind) =>
    classes.filter((item) => item.is_active && item.kind === kind),
  );
  const closed = classes.filter((item) => !item.is_active);

  return (
    <>
      <PageHeader
        title="반 · 선생님 관리"
        description="반마다 담당 선생님을 적어두고, 선생님별로 모아 볼 수 있어요."
        actions={
          <>
            <TeacherDialog />
            <TermLink plain href="/classes/new" className={buttonVariants({ size: "lg" })}>
              반 추가
            </TermLink>
          </>
        }
      />
      <ClassTable classes={active} teachers={teachers} />
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[0.8125rem] text-muted-foreground">
          담당을 바꾸면 이전 담당 기록은 남아요. 반 이름을 누르면 학생 명단과 시간표를 고칠 수
          있어요.
        </p>
        <ClassOptionsDialog
          key={[...days, "/", ...timeSlots].join("\n")}
          days={days}
          timeSlots={timeSlots}
        />
      </div>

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
