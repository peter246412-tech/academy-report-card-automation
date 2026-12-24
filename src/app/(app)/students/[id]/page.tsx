import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { Card, PageHeader, Section } from "@/components/app/page-layout";
import { StudentStatusLabel } from "@/components/app/student-status";
import { TermLink } from "@/components/app/term-link";
import { ViewOnly } from "@/components/app/view-only";
import { getRole } from "@/lib/auth/viewer";
import { CLASS_KIND_LABELS, CLASS_KINDS } from "@/lib/config/school";
import {
  getStudent,
  getStudentContact,
  getStudentRecords,
  listClasses,
  listEnrollments,
} from "@/lib/data/school";
import { can } from "@/lib/config/staff";
import { formatDate, todayInSeoul } from "@/lib/dates";
import { ClassAssignment } from "./class-assignment";
import { ContactForm } from "./contact-form";
import { DeleteStudent } from "./delete-student";
import { StatusActions } from "./status-actions";
import { StudentForm } from "./student-form";

export const metadata: Metadata = { title: "학생 상세" };

export default async function StudentPage({ params }: PageProps<"/students/[id]">) {
  const { id } = await params;
  const student = await getStudent(id);
  if (!student) notFound();
  const [classes, history, contact, role, records] = await Promise.all([
    listClasses(),
    listEnrollments({ student_id: id }),
    getStudentContact(id),
    getRole(),
    getStudentRecords(id),
  ]);
  const canEdit = can(role, "students");
  const today = todayInSeoul();
  const statusDate = student.paused_at ?? student.withdrawn_at;

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="-mb-8">
        <PageHeader
          title={student.name}
          back={{ href: "/students", label: "학생관리" }}
          meta={
            <>
              <StudentStatusLabel status={student.status} />
              {statusDate && <span className="text-sm">{formatDate(statusDate)}부터</span>}
            </>
          }
          actions={
            canEdit && (
              <>
                <StatusActions key={student.status} student={student} today={today} />
                <DeleteStudent
                  id={student.id}
                  name={student.name}
                  records={records}
                  isAdmin={role === "admin"}
                />
              </>
            )
          }
        />
        {!canEdit && <ViewOnly permission="students" what="학생 정보와 연락처, 반 배정은" />}
      </div>

      <StudentForm student={student} canEdit={canEdit} />
      <ContactForm studentId={student.id} contact={contact} canEdit={canEdit} />

      <Section title="현재 반">
        <Card>
          {student.status === "withdrawn" ? (
            <p>퇴원한 학생입니다. 오른쪽 위 [복귀 처리]를 하면 반을 배정할 수 있습니다.</p>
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
                    canEdit={canEdit}
                  />
                );
              })}
            </div>
          )}
        </Card>
      </Section>

      <Section title="반 배정 이력">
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
                아직 배정한 반이 없습니다. 위 [현재 반]에서 반을 고르면 여기에 기록이 남습니다.
              </EmptyRow>
            )}
          </tbody>
        </DataTable>
      </Section>
    </div>
  );
}
