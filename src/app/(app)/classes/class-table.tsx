"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { SaveMessage, useSave } from "@/components/app/form";
import { TermLink } from "@/components/app/term-link";
import { NativeSelect } from "@/components/ui/native-select";
import type { ClassRow } from "@/lib/classes";
import { CLASS_KIND_LABELS } from "@/lib/config/school";
import { nameWithRole, STAFF_ROLE_LABELS } from "@/lib/config/staff";
import type { TeacherRow } from "@/lib/data/school";
import { cn } from "@/lib/utils";
import { setClassTeacher } from "./teacher-actions";

const VIEWS = [
  { value: "regular", label: "정규반", matches: (item: ClassRow) => item.kind === "regular" },
  { value: "grammar", label: "문법반", matches: (item: ClassRow) => item.kind === "grammar" },
  { value: "none", label: "담당 미정", matches: (item: ClassRow) => !item.teacher_id },
] as const;

export function ClassTable({
  classes,
  teachers,
  canEdit,
}: {
  classes: ClassRow[];
  teachers: TeacherRow[];
  canEdit: boolean;
}) {
  const requested = useSearchParams().get("view");
  const [selected, setSelected] = useState(requested);
  const view = VIEWS.find((item) => item.value === selected) ?? VIEWS[0];
  const visible = classes.filter(view.matches);

  // 상세 화면에 다녀와도 고른 칩이 남도록 주소에 함께 적는다.
  function select(value: string) {
    setSelected(value);
    const params = new URLSearchParams(window.location.search);
    if (value === VIEWS[0].value) params.delete("view");
    else params.set("view", value);
    const query = params.toString();
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }

  return (
    <>
      <div role="group" aria-label="반 골라 보기" className="mb-7 flex flex-wrap gap-2">
        {VIEWS.map((item) => {
          const count = classes.filter(item.matches).length;
          const pressed = item === view;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={pressed}
              onClick={() => select(item.value)}
              className={cn(
                "h-11 rounded-full border px-4 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:h-10",
                pressed
                  ? "border-primary bg-primary text-primary-foreground"
                  : item.value === "none" && count > 0
                    ? "border-notice-border bg-notice text-notice-foreground"
                    : "bg-card text-secondary-foreground hover:border-gold",
              )}
            >
              {item.label} <span className="tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>

      <DataTable>
        <thead>
          <tr>
            <Th>반</Th>
            <Th>구분</Th>
            <Th>요일 · 시간</Th>
            <Th className="text-right">학생</Th>
            <Th className="w-64 pl-6">담당</Th>
          </tr>
        </thead>
        <tbody>
          {visible.map((item) => (
            <tr key={item.id} className="hover:bg-muted/60">
              <Td>
                <TermLink href={`/classes/${item.id}`}>{item.name}</TermLink>
              </Td>
              <Td>{CLASS_KIND_LABELS[item.kind]}</Td>
              <Td className="tabular-nums">
                {[item.days, item.time_slot].filter(Boolean).join(" ")}
              </Td>
              <Td className="text-right tabular-nums">
                {item.enrolled_count}명{item.paused_count > 0 && ` (휴원 ${item.paused_count}명)`}
              </Td>
              <Td className="py-2.5 pl-6">
                {canEdit ? (
                  <TeacherSelect item={item} teachers={teachers} />
                ) : (
                  <ClassTeacher item={item} />
                )}
              </Td>
            </tr>
          ))}
          {visible.length === 0 && (
            <EmptyRow colSpan={5}>
              {classes.length === 0
                ? canEdit
                  ? "아직 반이 없습니다. 오른쪽 위 [반 만들기]를 눌러 시작하세요."
                  : "아직 반이 없습니다. 원장님이나 데스크실장님이 반을 만들면 여기에 나옵니다."
                : view.value === "none"
                  ? "담당 미정인 반이 없습니다. 모든 반에 담당이 있습니다."
                  : `아직 ${view.label}이 없습니다.${canEdit ? " 오른쪽 위 [반 만들기]를 눌러 주세요." : ""}`}
            </EmptyRow>
          )}
        </tbody>
      </DataTable>
    </>
  );
}

/** 이름 옆에 역할을 작게 붙인다. */
export function ClassTeacher({ item }: { item: ClassRow }) {
  if (!item.teacher_name) return "담당 미정";
  return (
    <>
      {item.teacher_name}
      {item.teacher_role && (
        <span className="text-xs"> · {STAFF_ROLE_LABELS[item.teacher_role]}</span>
      )}
    </>
  );
}

function TeacherSelect({ item, teachers }: { item: ClassRow; teachers: TeacherRow[] }) {
  const [choice, setChoice] = useState("");
  const { pending, error, save } = useSave();
  const current = item.teacher_id ?? "";

  function change(teacherId: string) {
    setChoice(teacherId);
    save(() => setClassTeacher({ classId: item.id, teacherId, expectedTeacherId: current }));
  }

  return (
    <div className="flex flex-col gap-1">
      <NativeSelect
        aria-label={`${item.name} 담당`}
        value={pending ? choice : current}
        disabled={pending}
        onChange={(event) => change(event.target.value)}
        className={cn(
          "w-48",
          !current &&
            "[&>select]:border-notice-border [&>select]:bg-notice [&>select]:font-medium [&>select]:text-notice-foreground",
        )}
      >
        <option value="">담당 미정</option>
        {teachers.map((teacher) => (
          <option key={teacher.id} value={teacher.id}>
            {nameWithRole(teacher.name, teacher.role)}
          </option>
        ))}
      </NativeSelect>
      <SaveMessage error={error} />
    </div>
  );
}
