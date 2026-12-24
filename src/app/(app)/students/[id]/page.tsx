import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { MoreActions } from "@/components/app/more-actions";
import { PageHeader, Section } from "@/components/app/page-layout";
import { StudentStatusLabel } from "@/components/app/student-status";
import { TermLink } from "@/components/app/term-link";
import { getRole } from "@/lib/auth/viewer";
import { CLASS_KIND_LABELS } from "@/lib/config/school";
import { can } from "@/lib/config/staff";
import { getStudent, getStudentRecords, listEnrollments } from "@/lib/data/school";
import { formatDate } from "@/lib/dates";
import { DeleteStudent } from "./delete-student";

export const metadata: Metadata = { title: "반 이동 이력" };

/** 반 이동 이력만 본다. 학생 정보는 학생관리 목록에서 고친다. */
export default async function StudentPage({ params }: PageProps<"/students/[id]">) {
  const { id } = await params;
  const student = await getStudent(id);
  if (!student) notFound();
  const [history, role, records] = await Promise.all([
    listEnrollments({ student_id: id }),
    getRole(),
    getStudentRecords(id),
  ]);
  const statusDate = student.paused_at ?? student.withdrawn_at;

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={student.name}
        description={`${formatDate(student.enrolled_at)} 등록 · 학생 정보는 학생관리 목록에서 고칩니다.`}
        back={{ href: "/students", label: "학생관리" }}
        meta={
          <>
            <StudentStatusLabel status={student.status} />
            {statusDate && <span className="text-sm">{formatDate(statusDate)}부터</span>}
          </>
        }
        actions={
          can(role, "students") && (
            <MoreActions>
              <DeleteStudent
                id={student.id}
                name={student.name}
                records={records}
                isAdmin={role === "admin"}
              />
            </MoreActions>
          )
        }
      />
      <Section title="반 이동 이력">
        <DataTable>
          <thead>
            <tr>
              <Th>구분</Th>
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
            {history.length === 0 && (
              <EmptyRow colSpan={4}>
                아직 다닌 반이 없습니다. 학생관리 목록에서 반을 고르면 여기에 기록이 남습니다.
              </EmptyRow>
            )}
          </tbody>
        </DataTable>
      </Section>
    </div>
  );
}
