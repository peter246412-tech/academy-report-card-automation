"use client";

import { useState, type SubmitEvent } from "react";
import { Field, formValues, SaveMessage, useSave } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { ClassRow } from "@/lib/classes";
import { gradeLabel } from "@/lib/config/school";
import type { StudentRow } from "@/lib/data/school";
import { assignClass } from "../../students/actions";

export function AddStudent({
  item,
  students,
  today,
}: {
  item: ClassRow;
  students: StudentRow[];
  today: string;
}) {
  const [studentId, setStudentId] = useState("");
  const { pending, error, save } = useSave();

  const currentOf = (student: StudentRow) =>
    item.kind === "regular"
      ? { id: student.regular_class_id, name: student.regular_class_name }
      : { id: student.grammar_class_id, name: student.grammar_class_name };
  const selected = students.find((student) => student.id === studentId);
  const moving = selected && currentOf(selected).id;

  const groups = [
    { label: "반 없음", rows: students.filter((student) => !currentOf(student).id) },
    { label: "다른 반에서 이동", rows: students.filter((student) => currentOf(student).id) },
  ];

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const value = formValues(event.currentTarget);
    save(() =>
      assignClass({
        studentId: selected.id,
        kind: item.kind,
        classId: item.id,
        expectedClassId: currentOf(selected).id ?? "",
        date: value("date"),
      }),
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      aria-label="학생 추가"
      className="mb-4 grid items-end gap-3 sm:grid-cols-[1fr_11rem_auto]"
    >
      <Field label="학생 추가">
        {(id) => (
          <NativeSelect
            id={id}
            value={studentId}
            onChange={(event) => setStudentId(event.target.value)}
            className="w-full"
            required
          >
            <option value="">학생 선택</option>
            {groups.map(
              (group) =>
                group.rows.length > 0 && (
                  <optgroup key={group.label} label={group.label}>
                    {group.rows.map((student) => (
                      <option key={student.id} value={student.id}>
                        {[student.name, gradeLabel(student.school_grade), currentOf(student).name]
                          .filter(Boolean)
                          .join(" · ")}
                      </option>
                    ))}
                  </optgroup>
                ),
            )}
          </NativeSelect>
        )}
      </Field>
      <Field label="시작일">
        {(id) => (
          <Input id={id} name="date" type="date" defaultValue={today} max={today} required />
        )}
      </Field>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "저장 중" : moving ? "이 반으로 옮기기" : "추가하기"}
      </Button>
      <div className="empty:hidden sm:col-span-3">
        <SaveMessage error={error} />
      </div>
    </form>
  );
}
