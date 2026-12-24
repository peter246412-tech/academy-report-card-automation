"use client";

import type { SubmitEvent } from "react";
import { Field, formValues, SaveButton, SaveMessage, useSave } from "@/components/app/form";
import { Card, Section } from "@/components/app/page-layout";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { gradeLabel, SCHOOL_GRADES } from "@/lib/config/school";
import type { StudentRow } from "@/lib/data/school";
import { saveStudent } from "../actions";

const FORM_ID = "student-form";

export function StudentForm({ student, canEdit }: { student: StudentRow; canEdit: boolean }) {
  const { pending, error, dirty, touch, save } = useSave();

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = formValues(event.currentTarget);
    save(() =>
      saveStudent({
        id: student.id,
        name: value("name"),
        schoolGrade: value("grade") as "",
        enrolledAt: value("enrolledAt"),
        updatedAt: student.updated_at,
      }),
    );
  }

  return (
    <Section
      title="기본 정보"
      action={
        canEdit && <SaveButton form={FORM_ID} pending={pending} error={error} dirty={dirty} />
      }
    >
      <Card>
        <form
          id={FORM_ID}
          onSubmit={onSubmit}
          onInput={touch}
          className="grid items-end gap-4 sm:grid-cols-[1fr_9rem_11rem]"
        >
          {/* 저장된 값이 바뀌면 입력칸만 새로 만든다. 저장 상태는 남긴다. */}
          <fieldset key={student.updated_at} disabled={!canEdit} className="contents">
            <Field label="이름">
              {(id) => (
                <Input
                  id={id}
                  name="name"
                  defaultValue={student.name}
                  autoComplete="off"
                  required
                />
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
          </fieldset>
          <div className="empty:hidden has-[>:only-child:empty]:hidden sm:col-span-3">
            <SaveMessage error={error} />
          </div>
        </form>
      </Card>
    </Section>
  );
}
