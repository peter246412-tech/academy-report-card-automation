import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { StudentStatusLabel } from "@/components/app/student-status";
import { TermLink } from "@/components/app/term-link";
import { CLASS_KIND_LABELS, CLASS_KINDS } from "@/lib/config/school";
import { getStudent, listClasses, listEnrollments } from "@/lib/data/school";
import { formatDate, todayInSeoul } from "@/lib/dates";
import { ClassAssignment } from "./class-assignment";
import { StatusActions } from "./status-actions";
import { StudentForm } from "./student-form";

export const metadata: Metadata = { title: "학생 상세" };

export default async function StudentPage({ params }: PageProps<"/students/[id]">) {
  const { id } = await params;
  const student = await getStudent(id);
  if (!student) notFound();
  const [classes, history] = await Promise.all([
    listClasses(),
    listEnrollments({ student_id: id }),
  ]);
  const today = todayInSeoul();
  const statusDate = student.paused_at ?? student.withdrawn_at;

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <header>
        <TermLink href="/students" className="text-sm">
          학생관리
        </TermLink>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{student.name}</h1>
          <StudentStatusLabel status={student.status} />
          {statusDate && (
            <span className="text-sm text-muted-foreground">{formatDate(statusDate)}부터</span>
          )}
          <div className="ml-auto flex gap-2">
            <StatusActions key={student.status} student={student} today={today} />
          </div>
        </div>
      </header>

      <section aria-labelledby="info">
        <h2 id="info" className="mb-3 font-semibold">
          기본 정보
        </h2>
        <StudentForm student={student} />
      </section>

      <section aria-labelledby="classes">
        <h2 id="classes" className="mb-3 font-semibold">
          현재 반
        </h2>
        {student.status === "withdrawn" ? (
          <p className="text-sm text-muted-foreground">
            퇴원한 학생입니다. 복귀 처리하면 반을 배정할 수 있습니다.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {CLASS_KINDS.map((kind) => {
              const currentId =
                kind === "regular" ? student.regular_class_id : student.grammar_class_id;
              return (
                <ClassAssignment
                  key={`${kind}-${currentId}`}
                  studentId={student.id}
                  kind={kind}
                  currentId={currentId}
                  classes={classes}
                  today={today}
                />
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="history">
        <h2 id="history" className="mb-3 font-semibold">
          반 배정 이력
        </h2>
        <DataTable>
          <thead>
            <tr>
              <Th>종류</Th>
              <Th>반</Th>
              <Th>시작일</Th>
              <Th>종료일</Th>
            </tr>
          </thead>
          <tbody>
            {history.map((row) => (
              <tr key={row.id}>
                <Td>{CLASS_KIND_LABELS[row.class_kind]}</Td>
                <Td>
                  <TermLink href={`/classes/${row.class_id}`}>{row.class_name}</TermLink>
                </Td>
                <Td className="tabular-nums">{formatDate(row.start_date)}</Td>
                <Td className="tabular-nums">{row.end_date ? formatDate(row.end_date) : "현재"}</Td>
              </tr>
            ))}
            {history.length === 0 && <EmptyRow colSpan={4}>아직 배정한 반이 없습니다.</EmptyRow>}
          </tbody>
        </DataTable>
      </section>
    </div>
  );
}
