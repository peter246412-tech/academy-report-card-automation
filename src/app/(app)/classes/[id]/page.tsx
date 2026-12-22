import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { Card, PageHeader, Section } from "@/components/app/page-layout";
import { StudentStatusLabel } from "@/components/app/student-status";
import { TermLink } from "@/components/app/term-link";
import { CLASS_KIND_LABELS, gradeLabel } from "@/lib/config/school";
import {
  getClass,
  getClassFormOptions,
  listEnrollments,
  listStudents,
  listTeacherChanges,
} from "@/lib/data/school";
import { formatDate, todayInSeoul } from "@/lib/dates";
import { ClassForm } from "../class-form";
import { ActiveToggle } from "./active-toggle";
import { AddStudent } from "./add-student";

export const metadata: Metadata = { title: "반 상세" };

export default async function ClassPage({ params }: PageProps<"/classes/[id]">) {
  const { id } = await params;
  const item = await getClass(id);
  if (!item) notFound();
  const [options, enrollments, students, teacherChanges] = await Promise.all([
    getClassFormOptions(),
    listEnrollments({ class_id: id }),
    listStudents(),
    listTeacherChanges(id),
  ]);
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
            <span className="text-sm text-muted-foreground">
              {CLASS_KIND_LABELS[item.kind]} · {item.teacher_name ?? "담당 미정"}
              {!item.is_active && ` · ${formatDate(item.closed_at)} 폐강`}
            </span>
          }
          actions={
            <ActiveToggle
              key={String(item.is_active)}
              classId={item.id}
              name={item.name}
              active={item.is_active}
              studentCount={current.length}
            />
          }
        />
      </div>

      <Section title="현재 학생" aside={`${current.length}명`}>
        {item.is_active && (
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
            {current.length === 0 && <EmptyRow colSpan={4}>배정된 학생이 없습니다.</EmptyRow>}
          </tbody>
        </DataTable>
      </Section>

      <Section title="반 정보">
        <Card>
          <ClassForm item={item} options={options} />
        </Card>
      </Section>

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
