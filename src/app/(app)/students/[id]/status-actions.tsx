"use client";

import type { SubmitEvent } from "react";
import { Field, formValues, SaveMessage, useSave } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { StudentStatus } from "@/lib/config/school";
import type { StudentRow } from "@/lib/data/school";
import { setStudentStatus } from "../actions";

const ACTIONS: Record<
  "pause" | "withdraw" | "return" | "rejoin",
  { to: StudentStatus; label: string; dateLabel: string; description: string }
> = {
  pause: {
    to: "paused",
    label: "휴원",
    dateLabel: "휴원일",
    description: "지금 반 배정은 그대로 두고, 재원생 수에서는 뺍니다.",
  },
  withdraw: {
    to: "withdrawn",
    label: "퇴원",
    dateLabel: "퇴원일",
    description: "현재 반 배정을 끝냅니다. 학생 정보와 지난 기록은 그대로 남습니다.",
  },
  return: {
    to: "enrolled",
    label: "복귀",
    dateLabel: "복귀일",
    description: "휴원 전에 다니던 반으로 바로 돌아옵니다.",
  },
  rejoin: {
    to: "enrolled",
    label: "복귀",
    dateLabel: "복귀일",
    description: "재원생으로 되돌립니다. 반은 복귀 후 다시 배정해 주세요.",
  },
};

const AVAILABLE: Record<StudentStatus, (keyof typeof ACTIONS)[]> = {
  enrolled: ["pause", "withdraw"],
  paused: ["return", "withdraw"],
  withdrawn: ["rejoin"],
};

export function StatusActions({ student, today }: { student: StudentRow; today: string }) {
  return AVAILABLE[student.status].map((key) => (
    <StatusDialog key={key} student={student} today={today} action={ACTIONS[key]} />
  ));
}

function StatusDialog({
  student,
  today,
  action,
}: {
  student: StudentRow;
  today: string;
  action: (typeof ACTIONS)[keyof typeof ACTIONS];
}) {
  const { pending, error, save } = useSave();
  const needsDate = action.to !== "enrolled";

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = formValues(event.currentTarget);
    save(() =>
      setStudentStatus({
        studentId: student.id,
        status: action.to,
        expectedStatus: student.status,
        date: needsDate ? value("date") : today,
      }),
    );
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">{action.label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {student.name} 학생 {action.label}
          </DialogTitle>
          <DialogDescription>{action.description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          {needsDate && (
            <Field label={action.dateLabel}>
              {(id) => (
                <Input id={id} name="date" type="date" defaultValue={today} max={today} required />
              )}
            </Field>
          )}
          <SaveMessage error={error} />
          <Button type="submit" className="self-end" disabled={pending}>
            {pending ? "저장하는 중" : `${action.label} 처리`}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
