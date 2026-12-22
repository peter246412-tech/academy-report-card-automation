"use client";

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
import { setClassActive } from "../actions";

export function ActiveToggle({
  classId,
  name,
  active,
  studentCount,
}: {
  classId: string;
  name: string;
  active: boolean;
  studentCount: number;
}) {
  const { pending, error, save } = useSave();
  const label = active ? "폐강" : "다시 열기";
  const blocked = active && studentCount > 0;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">{label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {name} {label}
          </DialogTitle>
          <DialogDescription>
            {blocked
              ? `학생 ${studentCount}명이 남아 있어 폐강할 수 없습니다. 학생을 다른 반으로 옮긴 뒤 다시 시도해 주세요. 휴원생도 포함됩니다.`
              : active
                ? "반 목록에서 빠지지만 지난 배정 이력과 성적 기록은 남습니다."
                : "운영 중인 반으로 되돌립니다."}
          </DialogDescription>
        </DialogHeader>
        <SaveMessage error={error} />
        {!blocked && (
          <Button
            className="justify-self-end"
            disabled={pending}
            onClick={() => save(() => setClassActive(classId, !active))}
          >
            {pending ? "저장하는 중" : label}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
