"use client";

import type { ReactNode } from "react";
import { Field } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ActionResult } from "@/lib/action-result";
import type { ClassRow } from "@/lib/classes";
import {
  CLASS_KIND_LABELS,
  STUDENT_FIELD_LABELS,
  type ClassKind,
  type StudentField,
} from "@/lib/config/school";
import type { StudentRow } from "@/lib/data/school";
import { formatPhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { cleanText } from "@/lib/validation";
import { assignClass, saveStudentCell } from "./actions";
import { useCell } from "./use-autosave";

const CONTROL =
  "h-10 w-full rounded-md border border-border bg-card px-2 text-base outline-none hover:border-input focus-visible:border-gold focus-visible:ring-3 focus-visible:ring-gold/30 disabled:bg-muted disabled:text-foreground disabled:opacity-100 aria-invalid:border-notice-foreground aria-invalid:bg-notice max-md:h-11 md:text-sm";
const SELECT =
  "appearance-none truncate bg-[url('/chevron.svg')] bg-[length:0.875rem] bg-[position:right_0.25rem_center] bg-no-repeat pr-5";

function CellError({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-1 text-xs whitespace-normal text-notice-foreground">
      {children}
    </p>
  );
}

type TextField = Exclude<StudentField, "school_grade" | "care_pickup">;
const PHONES: readonly StudentField[] = ["phone", "mother_phone", "father_phone", "care_phone"];

/** 적고 칸을 벗어나면 저장한다. */
export function TextCell({
  student,
  field,
  id,
}: {
  student: StudentRow;
  field: TextField;
  id?: string;
}) {
  const isPhone = PHONES.includes(field);
  const cell = useCell(`${student.id}.${field}`, student[field] ?? "", (value, expected) =>
    saveStudentCell({ id: student.id, field, value, expected }),
  );
  const finish = () => {
    const text = cleanText(cell.text);
    void cell.commit(isPhone ? (formatPhone(text) ?? text) : text);
  };
  return (
    <>
      <input
        id={id}
        aria-label={id ? undefined : `${student.name} ${STUDENT_FIELD_LABELS[field]}`}
        aria-invalid={cell.error ? true : undefined}
        type={isPhone ? "tel" : "text"}
        inputMode={field === "parent_code" ? "numeric" : undefined}
        maxLength={field === "parent_code" ? 4 : field === "care_extension" ? 20 : 100}
        autoComplete="off"
        spellCheck={false}
        value={cell.text}
        onChange={(event) => cell.setText(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) finish();
        }}
        className={cn(CONTROL, isPhone && "tabular-nums", field === "name" && "font-semibold")}
      />
      <CellError>{cell.error}</CellError>
    </>
  );
}

/** 고르면 바로 저장한다. */
export function SelectCell({
  cellKey,
  label,
  value,
  disabled,
  save,
  children,
}: {
  cellKey: string;
  label: string;
  value: string;
  disabled?: boolean;
  save: (next: string, expected: string) => Promise<ActionResult>;
  children: ReactNode;
}) {
  const cell = useCell(cellKey, value, save);
  return (
    <>
      <select
        aria-label={label}
        aria-invalid={cell.error ? true : undefined}
        value={cell.text}
        disabled={disabled}
        onChange={(event) => void cell.commit(event.target.value)}
        className={cn(CONTROL, SELECT)}
      >
        {children}
      </select>
      <CellError>{cell.error}</CellError>
    </>
  );
}

export function ClassCell({
  student,
  kind,
  classes,
  today,
  onMoved,
}: {
  student: StudentRow;
  kind: ClassKind;
  classes: ClassRow[];
  today: string;
  onMoved: (message: string) => void;
}) {
  const current = kind === "regular" ? student.regular_class_id : student.grammar_class_id;
  return (
    <SelectCell
      cellKey={`${student.id}.${kind}`}
      label={`${student.name} ${CLASS_KIND_LABELS[kind]}`}
      value={current ?? ""}
      disabled={student.status === "withdrawn"}
      save={async (classId, expectedClassId) => {
        const result = await assignClass({
          studentId: student.id,
          kind,
          classId,
          expectedClassId,
          date: today,
        });
        const to = classes.find((item) => item.id === classId)?.name;
        if (result.ok && kind === "regular") {
          onMoved(
            to
              ? `${student.name} 학생을 ${to} 반으로 옮겼습니다.`
              : `${student.name} 학생을 반에서 뺐습니다.`,
          );
        }
        return result;
      }}
    >
      <option value="">{kind === "regular" ? "반 없음" : "–"}</option>
      {classes
        .filter((item) => item.kind === kind && item.is_active)
        .map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
    </SelectCell>
  );
}

/** 돌봄 픽업 여부. 픽업이면 학교와 전화번호를 적는 창을 열 수 있다. */
export function CareCell({ student }: { student: StudentRow }) {
  const cell = useCell(
    `${student.id}.care_pickup`,
    String(student.care_pickup),
    (value, expected) =>
      saveStudentCell({ id: student.id, field: "care_pickup", value, expected }),
  );
  const on = cell.text === "true";
  return (
    <>
      <div className="flex items-center gap-1">
        <label className="flex h-10 shrink-0 cursor-pointer items-center gap-1.5 pr-1 max-md:h-11">
          <input
            type="checkbox"
            aria-label={`${student.name} 돌봄 픽업`}
            checked={on}
            onChange={(event) => void cell.commit(String(event.target.checked))}
            className="size-5 accent-primary"
          />
          픽업
        </label>
        {on && (
          <Dialog>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                aria-label={`${student.name} 돌봄교실 ${student.care_school ?? "적기"}`}
                className="min-w-0 shrink px-2 md:h-10"
              >
                <span className="truncate">{student.care_school ?? "학교 적기"}</span>
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{student.name} 학생 돌봄교실</DialogTitle>
                <DialogDescription>칸을 벗어나면 저절로 저장됩니다.</DialogDescription>
              </DialogHeader>
              {(["care_school", "care_phone", "care_extension"] as const).map((field) => (
                <Field key={field} label={STUDENT_FIELD_LABELS[field]}>
                  {(id) => <TextCell id={id} student={student} field={field} />}
                </Field>
              ))}
            </DialogContent>
          </Dialog>
        )}
      </div>
      <CellError>{cell.error}</CellError>
    </>
  );
}
