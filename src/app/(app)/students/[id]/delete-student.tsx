"use client";

import { DeleteDialog } from "@/components/app/delete-dialog";
import type { StudentRecords } from "@/lib/data/school";
import { deleteStudent } from "../actions";

/** 기록이 있는 학생은 퇴원 처리를 권하고 원장만 삭제할 수 있다. */
export function DeleteStudent({
  id,
  name,
  records,
  isAdmin,
}: {
  id: string;
  name: string;
  records: StudentRecords;
  isAdmin: boolean;
}) {
  const items = [
    records.cards > 0 && `성적표 ${records.cards}장(점수·코멘트)`,
    records.papers > 0 && `시험지 ${records.papers}개`,
    records.history > 0 && `지난 반 배정 이력 ${records.history}건`,
  ].filter(Boolean);
  const hasRecords = items.length > 0;
  const blocked = records.locked || (hasRecords && !isAdmin);

  return (
    <DeleteDialog
      label="학생 삭제"
      title={blocked ? `${name} 학생은 삭제할 수 없습니다` : `${name} 학생을 삭제할까요?`}
      blocked={blocked}
      onDelete={() => deleteStudent(id)}
      next="/students"
    >
      {hasRecords && "퇴원 처리를 권장합니다. 퇴원 처리하면 지난 기록이 그대로 남습니다. "}
      {records.locked
        ? "잠긴 분기에 이 학생의 기록이 있어 삭제할 수 없습니다."
        : blocked
          ? `남아 있는 기록: ${items.join(", ")}. 기록이 있는 학생은 원장님만 삭제할 수 있습니다.`
          : hasRecords
            ? `삭제하면 학생 정보와 연락처, ${items.join(", ")}까지 함께 삭제됩니다. 이 학생이 빠진 만큼 반 평균도 바뀝니다. 되돌릴 수 없습니다.`
            : "성적이나 시험지 기록이 없는 학생입니다. 학생 정보와 연락처, 반 배정이 삭제되고 되돌릴 수 없습니다."}
    </DeleteDialog>
  );
}
