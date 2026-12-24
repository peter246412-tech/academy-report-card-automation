"use client";

import { DeleteDialog } from "@/components/app/delete-dialog";
import type { ClassKind } from "@/lib/config/school";
import type { ClassRecords } from "@/lib/data/school";
import { deleteClass } from "../actions";

/** 성적이 있는 반은 폐강을 권하고 원장만 삭제할 수 있다. */
export function DeleteClass({
  id,
  name,
  kind,
  records,
  isAdmin,
}: {
  id: string;
  name: string;
  kind: ClassKind;
  records: ClassRecords;
  isAdmin: boolean;
}) {
  const blocked = records.students > 0 || records.locked || (records.cards > 0 && !isAdmin);
  const reason =
    records.students > 0
      ? `학생 ${records.students}명이 남아 있습니다. 학생을 다른 반으로 옮긴 뒤 다시 시도해 주세요. 휴원생도 포함됩니다.`
      : records.locked
        ? "잠긴 분기에 이 반의 기록이 있습니다. 더 쓰지 않는 반이면 [폐강하기]를 눌러 주세요."
        : `학생 ${records.cards}명의 성적이 있어 원장님만 삭제할 수 있습니다. 더 쓰지 않는 반이면 [폐강하기]를 눌러 주세요.`;
  const history = records.history > 0 ? `지난 배정 이력 ${records.history}건` : "";
  // 문법반은 평균을 나누는 데만 쓰므로 점수 자체는 정규반 성적표에 남는다.
  const lost =
    kind === "regular"
      ? `삭제하면 이 반의 점수·코멘트 ${records.cards}명분이 함께 삭제됩니다.`
      : `삭제하면 학생 ${records.cards}명의 성적표에서 문법반이 비고 Grammar 평균이 나오지 않습니다. 점수는 남습니다.`;

  return (
    <DeleteDialog
      label="반 삭제"
      title={blocked ? `${name} 반은 삭제할 수 없습니다` : `${name} 반을 삭제할까요?`}
      blocked={blocked}
      onDelete={() => deleteClass(id)}
      next="/classes"
    >
      {blocked
        ? reason
        : records.cards > 0
          ? `폐강을 권장합니다. 폐강하면 지난 기록이 그대로 남습니다. ${lost} ${history && `${history}도 삭제됩니다. `}되돌릴 수 없습니다.`
          : history
            ? `반 정보와 ${history}이 삭제됩니다. 되돌릴 수 없습니다.`
            : "반 정보가 삭제됩니다. 되돌릴 수 없습니다."}
    </DeleteDialog>
  );
}
