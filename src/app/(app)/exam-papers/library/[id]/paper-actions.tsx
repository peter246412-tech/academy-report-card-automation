"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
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
import type { ExamPaperRow } from "@/lib/data/exam-papers";
import type { Area } from "@/lib/textbooks/areas";
import { copyExamPaper, updateExamPaper, type PaperInput } from "../actions";
import { PaperFields, rangeInput } from "../paper-fields";

export function EditPaper({ area, paper }: { area: Area; paper: ExamPaperRow }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<PaperInput>({
    ...rangeInput(paper),
    name: paper.name ?? "",
    nameFields: paper.name_fields,
    shrink: paper.shrink,
  });
  const { pending, error, save } = useSave();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          수정
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>시험지 수정</DialogTitle>
          <DialogDescription>
            범위와 이름, 머리글을 고칩니다. 공식 시험지의 내용은 바뀌지 않습니다.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            save(
              () => updateExamPaper(paper.id, paper.updated_at, value),
              () => setOpen(false),
            );
          }}
        >
          <PaperFields area={area} value={value} onChange={setValue} showShrink />
          <SaveMessage error={error} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              취소
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "저장 중" : "저장하기"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** 복제한 시험지로 바로 옮겨 간다. */
export function CopyPaper({ id }: { id: string }) {
  const router = useRouter();
  const { pending, error, save } = useSave();
  return (
    <>
      <Button
        variant="outline"
        size="lg"
        disabled={pending}
        onClick={() =>
          save(
            () => copyExamPaper(id),
            (copied) => router.push(`/exam-papers/library/${copied}`),
          )
        }
      >
        {pending ? "복제 중" : "복제"}
      </Button>
      <SaveMessage error={error} />
    </>
  );
}
