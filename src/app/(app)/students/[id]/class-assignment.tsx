"use client";

import { useState, type SubmitEvent } from "react";
import { ClassSelect } from "@/components/app/class-select";
import { Field, formValues, SaveMessage, useSave } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ClassRow } from "@/lib/classes";
import { CLASS_KIND_LABELS, type ClassKind } from "@/lib/config/school";
import { assignClass } from "../actions";

export function ClassAssignment({
  studentId,
  kind,
  currentId,
  classes,
  today,
  canEdit,
}: {
  studentId: string;
  kind: ClassKind;
  currentId: string | null;
  classes: ClassRow[];
  today: string;
  canEdit: boolean;
}) {
  const [classId, setClassId] = useState(currentId ?? "");
  const { pending, error, save } = useSave();
  const changed = classId !== (currentId ?? "");

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = formValues(event.currentTarget);
    save(() =>
      assignClass({
        studentId,
        kind,
        classId,
        expectedClassId: currentId ?? "",
        date: value("date"),
      }),
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      aria-label={CLASS_KIND_LABELS[kind]}
      className="grid items-end gap-3 sm:grid-cols-[1fr_11rem_auto]"
    >
      <Field label={CLASS_KIND_LABELS[kind]}>
        {(id) => (
          <ClassSelect
            id={id}
            classes={classes}
            kind={kind}
            value={classId}
            disabled={!canEdit}
            onChange={(event) => setClassId(event.target.value)}
          />
        )}
      </Field>
      {changed && (
        <>
          <Field label={currentId ? "옮긴 날" : "시작일"}>
            {(id) => (
              <Input id={id} name="date" type="date" defaultValue={today} max={today} required />
            )}
          </Field>
          <Button type="submit" disabled={pending}>
            {pending
              ? "저장 중"
              : !currentId
                ? "반 배정하기"
                : classId
                  ? "반 옮기기"
                  : "배정 끝내기"}
          </Button>
        </>
      )}
      <div className="empty:hidden sm:col-span-3">
        <SaveMessage error={error} />
      </div>
    </form>
  );
}
