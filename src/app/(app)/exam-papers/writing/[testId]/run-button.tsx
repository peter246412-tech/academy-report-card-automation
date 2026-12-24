"use client";

import { SaveMessage, useSave } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";

/** 누르면 바로 실행하고 결과를 옆에 보여준다. */
export function RunButton({
  label,
  run,
}: {
  label: string;
  run: () => Promise<ActionResult<number>>;
}) {
  const { pending, error, notice, save } = useSave();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => save(run, (count) => `${count}명을 저장했습니다.`)}
      >
        {pending ? "저장 중" : label}
      </Button>
      <SaveMessage error={error} notice={notice} />
    </div>
  );
}
