"use client";

import { useState, type ComponentProps, type SubmitEvent } from "react";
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
import {
  gradeLabel,
  SCHOOL_GRADES,
  STUDENT_FIELD_LABELS,
  type StudentField,
} from "@/lib/config/school";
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
  const [care, setCare] = useState(false);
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
          details: {
            phone: value("phone"),
            mother_phone: value("mother_phone"),
            father_phone: value("father_phone"),
            parent_code: value("parent_code"),
            care_pickup: care ? "true" : "false",
            care_school: value("care_school"),
            care_phone: value("care_phone"),
            care_extension: value("care_extension"),
          },
        }),
      () => {
        setOpen(false);
        setName("");
        setCare(false);
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg">신입 등록</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>신입 등록</DialogTitle>
          <DialogDescription>
            이름과 등록일만 있으면 됩니다. 나머지는 나중에 목록에서 적을 수 있습니다.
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
          {(["phone", "mother_phone", "father_phone"] as const).map((field) => (
            <DetailField key={field} field={field} type="tel" placeholder="010-0000-0000" />
          ))}
          <DetailField
            field="parent_code"
            placeholder="비우면 엄마 번호 뒤 4자리"
            inputMode="numeric"
            maxLength={4}
          />
          <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 font-medium sm:col-span-2">
            <input
              type="checkbox"
              checked={care}
              onChange={(event) => setCare(event.target.checked)}
              className="size-5 shrink-0 accent-primary"
            />
            학교 돌봄교실에서 픽업
          </label>
          {care && (
            <>
              <DetailField field="care_school" maxLength={100} />
              <DetailField field="care_phone" type="tel" />
              <DetailField field="care_extension" maxLength={20} />
            </>
          )}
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

function DetailField({ field, ...props }: { field: StudentField } & ComponentProps<typeof Input>) {
  return (
    <Field label={STUDENT_FIELD_LABELS[field]}>
      {(id) => <Input id={id} name={field} autoComplete="off" className="tabular-nums" {...props} />}
    </Field>
  );
}
