"use client";

import { SaveMessage, useSave } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { restoreExamClass } from "./actions";

/** 지운 반의 성적표를 지금 재원생으로 다시 만든다. */
export function RestoreClass({
  examId,
  classId,
  name,
}: {
  examId: string;
  classId: string;
  name: string;
}) {
  const { pending, error, save } = useSave();
  return (
    <>
      <Button
        variant="outline"
        disabled={pending}
        aria-label={`${name} 성적표 다시 만들기`}
        onClick={() => save(() => restoreExamClass(examId, classId))}
      >
        {pending ? "만드는 중" : "다시 만들기"}
      </Button>
      <SaveMessage error={error} />
    </>
  );
}
