import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookLists } from "@/components/app/book-lists";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { PageHeader, Section } from "@/components/app/page-layout";
import { StudentStatusLabel } from "@/components/app/student-status";
import { TermLink } from "@/components/app/term-link";
import { ViewOnly } from "@/components/app/view-only";
import { getRole } from "@/lib/auth/viewer";
import { CLASS_KIND_LABELS, gradeLabel } from "@/lib/config/school";
import { can } from "@/lib/config/staff";
import {
  getClass,
  getClassFormOptions,
  getClassRecords,
  listEnrollments,
  listStudents,
  listTeacherChanges,
} from "@/lib/data/school";
import { listBookNames } from "@/lib/data/textbooks";
import { formatDate, todayInSeoul } from "@/lib/dates";
import { ClassForm } from "../class-form";
import { ClassTeacher } from "../class-table";
import { ActiveToggle } from "./active-toggle";
import { AddStudent } from "./add-student";
import { DeleteClass } from "./delete-class";

export const metadata: Metadata = { title: "반 상세" };

export default async function ClassPage({ params }: PageProps<"/classes/[id]">) {
  const { id } = await params;
  const item = await getClass(id);
  if (!item) notFound();
  const [options, enrollments, students, teacherChanges, role, records, bookNames] = await Promise.all([
    getClassFormOptions(),
    listEnrollments({ class_id: id }),
    listStudents(),
    listTeacherChanges(id),
    getRole(),
    getClassRecords(id),
    listBookNames(),
  ]);
  const canEdit = can(role, "classes");
  const current = enrollments
    .filter((row) => !row.end_date)
    .sort((a, b) => a.student_name.localeCompare(b.student_name, "ko"));
  const past = enrollments.filter((row) => row.end_date);

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="-mb-8">
        <PageHeader
          title={item.name}
          back={{ href: "/classes", label: "반 · 선생님 관리" }}
          meta={
            <span className="text-base">
              {CLASS_KIND_LABELS[item.kind]} · <ClassTeacher item={item} />
              {!item.is_active && ` · ${formatDate(item.closed_at)} 폐강`}
            </span>
          }
          actions={
            canEdit && (
              <>
                <ActiveToggle
                  key={String(item.is_active)}
                  classId={item.id}
                  name={item.name}
                  active={item.is_active}
                  studentCount={current.length}
                />
                <DeleteClass
                  id={item.id}
                  name={item.name}
                  kind={item.kind}
                  records={records}
                  isAdmin={role === "admin"}
                />
              </>
            )
          }
        />
        {!canEdit && <ViewOnly permission="classes" what="반 정보는" />}
      </div>

      <Section title="현재 학생" aside={`${current.length}명`}>
        {item.is_active && can(role, "students") && (
          <AddStudent
            key={current.length}
            item={item}
            students={students.filter(
              (student) =>
                student.status !== "withdrawn" &&
                student.regular_class_id !== id &&
                student.grammar_class_id !== id,
            )}
            today={todayInSeoul()}
          />
        )}
        <DataTable>
          <thead>
            <tr>
              <Th>이름</Th>
              <Th>학년</Th>
              <Th>상태</Th>
              <Th>시작일</Th>
            </tr>
          </thead>
          <tbody>
            {current.map((row) => (
              <tr key={row.id} className="hover:bg-muted/60">
                <Td>
                  <TermLink href={`/students/${row.student_id}`}>{row.student_name}</TermLink>
                </Td>
                <Td>{gradeLabel(row.school_grade)}</Td>
                <Td>
                  <StudentStatusLabel status={row.student_status} />
                </Td>
                <Td className="tabular-nums">{formatDate(row.start_date)}</Td>
              </tr>
            ))}
            {current.length === 0 && (
              <EmptyRow colSpan={4}>
                {item.is_active && can(role, "students")
                  ? "아직 학생이 없습니다. 위에서 학생을 고르고 [추가하기]를 눌러 주세요."
                  : "배정된 학생이 없습니다."}
              </EmptyRow>
            )}
          </tbody>
        </DataTable>
      </Section>

      <BookLists names={bookNames} />
      <ClassForm item={item} options={options} canEdit={canEdit} />

      {past.length > 0 && (
        <Section title="지난 배정 이력">
          <DataTable>
            <thead>
              <tr>
                <Th>이름</Th>
                <Th>시작일</Th>
                <Th>종료일</Th>
              </tr>
            </thead>
            <tbody>
              {past.map((row) => (
                <tr key={row.id}>
                  <Td>
                    <TermLink href={`/students/${row.student_id}`}>{row.student_name}</TermLink>
                  </Td>
                  <Td className="tabular-nums">{formatDate(row.start_date)}</Td>
                  <Td className="tabular-nums">{formatDate(row.end_date)}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </Section>
      )}

      {teacherChanges.length > 0 && (
        <Section title="담당 변경 이력">
          <DataTable>
            <thead>
              <tr>
                <Th>바꾼 날</Th>
                <Th>이전 담당</Th>
                <Th>새 담당</Th>
                <Th>바꾼 사람</Th>
              </tr>
            </thead>
            <tbody>
              {teacherChanges.map((row) => (
                <tr key={row.id}>
                  <Td className="tabular-nums">
                    {formatDate(todayInSeoul(new Date(row.changed_at)))}
                  </Td>
                  <Td>{row.from_name ?? "담당 미정"}</Td>
                  <Td>{row.to_name ?? "담당 미정"}</Td>
                  <Td>{row.changed_by_name}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </Section>
      )}
    </div>
  );
}
