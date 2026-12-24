import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { Section } from "@/components/app/page-layout";
import type { ClassRow } from "@/lib/classes";
import { STAFF_ROLE_LABELS } from "@/lib/config/staff";
import type { TeacherRow } from "@/lib/data/school";
import { TeacherDialog } from "./teacher-dialog";

/** 반을 맡을 수 있는 선생님과 조교. */
export function TeacherList({
  teachers,
  classes,
  canEdit,
}: {
  teachers: TeacherRow[];
  classes: ClassRow[];
  canEdit: boolean;
}) {
  return (
    <Section title="선생님 · 조교" aside={`${teachers.length}명`}>
      <DataTable>
        <thead>
          <tr>
            <Th>이름</Th>
            <Th>역할</Th>
            <Th>맡은 반</Th>
            {canEdit && (
              <Th>
                <span className="sr-only">수정</span>
              </Th>
            )}
          </tr>
        </thead>
        <tbody>
          {teachers.map((teacher) => (
            <tr key={teacher.id}>
              <Td className="text-base font-semibold">{teacher.name}</Td>
              <Td>{STAFF_ROLE_LABELS[teacher.role]}</Td>
              <Td className="whitespace-normal">
                {classes
                  .filter((item) => item.teacher_id === teacher.id)
                  .map((item) => item.name)
                  .join(", ") || "없음"}
              </Td>
              {canEdit && (
                <Td className="text-right">
                  <TeacherDialog key={teacher.updated_at} teacher={teacher} />
                </Td>
              )}
            </tr>
          ))}
          {teachers.length === 0 && (
            <EmptyRow colSpan={canEdit ? 4 : 3}>
              {canEdit
                ? "아직 담당이 없습니다. 오른쪽 위 [담당 추가]에서 선생님이나 조교를 이름만으로 추가할 수 있습니다."
                : "아직 담당이 없습니다."}
            </EmptyRow>
          )}
        </tbody>
      </DataTable>
    </Section>
  );
}
