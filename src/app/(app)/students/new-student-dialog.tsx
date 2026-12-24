"use client";

import { useState, type SubmitEvent } from "react";
import { ClassSelect } from "@/components/app/class-select";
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
import { NativeSelect } from "@/components/ui/native-select";
import type { ClassRow } from "@/lib/classes";
import { gradeLabel, SCHOOL_GRADES } from "@/lib/config/school";
import type { StudentRow } from "@/lib/data/school";
import { cleanText } from "@/lib/validation";
import { registerStudent } from "./actions";

export function NewStudentDialog({
  classes,
  students,
  today,
}: {
  classes: ClassRow[];
  students: StudentRow[];
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const { pending, error, save } = useSave();
  const namesakes = students.filter((student) => student.name === cleanText(name));

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = formValues(event.currentTarget);
    save(
      () =>
        registerStudent({
          name,
          schoolGrade: value("grade") as "",
          enrolledAt: value("enrolledAt"),
          regularClassId: value("regular"),
          grammarClassId: value("grammar"),
        }),
      () => {
        setOpen(false);
        setName("");
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg">신입 등록</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>신입 등록</DialogTitle>
          <DialogDescription>
            반은 나중에 배정해도 됩니다. 연락처는 등록한 뒤 학생 화면에서 적습니다.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="이름">
              {(id) => (
                <Input
                  id={id}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="off"
                  required
                />
              )}
            </Field>
            <p role="status" className="mt-1.5 text-sm text-notice-foreground empty:hidden">
              {namesakes.length > 0 &&
                `같은 이름의 학생이 있습니다 (${namesakes
                  .map((student) => student.regular_class_name ?? "반 없음")
                  .join(", ")}). 다른 학생이면 그대로 등록하세요.`}
            </p>
          </div>
          <Field label="학년">
            {(id) => (
              <NativeSelect id={id} name="grade" className="w-full">
                <option value="">선택 안 함</option>
                {SCHOOL_GRADES.map((grade) => (
                  <option key={grade} value={grade}>
                    {gradeLabel(grade)}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field label="등록일">
            {(id) => <Input id={id} name="enrolledAt" type="date" defaultValue={today} required />}
          </Field>
          <Field label="정규반">
            {(id) => <ClassSelect id={id} name="regular" classes={classes} kind="regular" />}
          </Field>
          <Field label="문법반">
            {(id) => <ClassSelect id={id} name="grammar" classes={classes} kind="grammar" />}
          </Field>
          <div className="flex flex-wrap items-center justify-end gap-3 sm:col-span-2">
            <SaveMessage error={error} />
            <Button type="submit" disabled={pending}>
              {pending ? "저장 중" : "등록하기"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
