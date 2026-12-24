"use client";

import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Button } from "@/components/ui/button";
import { withTerm } from "@/lib/terms";
import { deleteWritingTest } from "../actions";

export function DeleteTest({ id, title, termId }: { id: string; title: string; termId: string }) {
  const router = useRouter();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" size="lg">
          시험지 지우기
        </Button>
      }
      title={`‘${title}’ 시험지를 지울까요?`}
      confirmLabel="지우기"
      onConfirm={async () => {
        const result = await deleteWritingTest(id);
        if (result.ok) router.replace(withTerm("/exam-papers/writing", termId));
        return result;
      }}
    >
      학생들의 문제와 채점지가 모두 지워지고 되돌릴 수 없습니다. 문장 은행은 그대로 남습니다.
    </ConfirmDialog>
  );
}
