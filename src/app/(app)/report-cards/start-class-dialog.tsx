"use client";

import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { SaveMessage, useSave } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { Subject } from "@/lib/config/report";
import { startExamClass } from "./actions";
import { SubjectCheckboxes } from "./subject-checkboxes";

/** 평가 과목을 정하고 지금 재원생으로 입력 표를 만든다. */
export function StartClassDialog({
  examId,
  termId,
  classId,
  className,
  studentCount,
  subjects,
  copied,
}: {
  examId: string;
  termId: string;
  classId: string;
  className: string;
  studentCount: number;
  subjects: Subject[];
  copied: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(subjects);
  const { pending, error, save } = useSave();

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    save(
      () => startExamClass(examId, classId, value),
      () => router.push(`/report-cards/${examId}/${classId}?term=${termId}`),
    );
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" aria-label={`${className} 입력 시작`}>
          입력 시작
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{className} 성적 입력</DialogTitle>
          <DialogDescription>
            지금 재원생 {studentCount}명으로 입력 표를 만듭니다. 휴원생은 빠지며, 학생과 과목은
            나중에도 바꿀 수 있습니다.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <SubjectCheckboxes value={value} onChange={setValue} />
          {copied && (
            <p className="text-[0.8125rem] text-muted-foreground">
              직전 시험의 평가 과목을 불러왔습니다.
            </p>
          )}
          <SaveMessage error={error} />
          <div className="flex justify-end">
            <Button type="submit" disabled={pending || value.length === 0}>
              {pending ? "만드는 중" : "입력 표 만들기"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
