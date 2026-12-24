"use client";

import { DeleteDialog } from "@/components/app/delete-dialog";
import { withTerm } from "@/lib/terms";
import { deleteWritingTest } from "../actions";

export function DeleteTest({
  id,
  title,
  termId,
  students,
}: {
  id: string;
  title: string;
  termId: string;
  students: number;
}) {
  return (
    <DeleteDialog
      label="시험지 삭제"
      size="lg"
      title={`‘${title}’ 시험지를 삭제할까요?`}
      onDelete={() => deleteWritingTest(id)}
      next={withTerm("/exam-papers/writing", termId)}
    >
      시험지를 삭제하면 학생 {students}명의 문제와 채점지가 함께 삭제됩니다. 되돌릴 수 없습니다.
      문장 은행은 그대로 남습니다.
    </DeleteDialog>
  );
}
