"use client";

import type { SubmitEvent } from "react";
import { Field, formValues, SaveMessage, useSave } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { gradeLabel, SCHOOL_GRADES } from "@/lib/config/school";
import type { StudentRow } from "@/lib/data/school";
import { saveStudent } from "../actions";

export function StudentForm({ student }: { student: StudentRow }) {
  const { pending, error, notice, save } = useSave();

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = formValues(event.currentTarget);
    save(
      () =>
        saveStudent({
          id: student.id,
          name: value("name"),
          schoolGrade: value("grade") as "",
          enrolledAt: value("enrolledAt"),
          updatedAt: student.updated_at,
        }),
      () => "저장했습니다.",
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid items-end gap-3 sm:grid-cols-[1fr_8rem_10rem_auto]">
      {/* 저장된 값이 바뀌면 입력칸만 새로 만든다. 저장 안내는 남긴다. */}
      <div key={student.updated_at} className="contents">
        <Field label="이름">
          {(id) => (
            <Input id={id} name="name" defaultValue={student.name} autoComplete="off" required />
          )}
        </Field>
        <Field label="학년">
          {(id) => (
            <NativeSelect
              id={id}
              name="grade"
              defaultValue={student.school_grade ?? ""}
              className="w-full"
            >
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
          {(id) => (
            <Input
              id={id}
              name="enrolledAt"
              type="date"
              defaultValue={student.enrolled_at}
              required
            />
          )}
        </Field>
      </div>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "저장하는 중" : "저장"}
      </Button>
      <div className="sm:col-span-4">
        <SaveMessage error={error} notice={notice} />
      </div>
    </form>
  );
}
