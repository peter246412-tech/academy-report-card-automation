"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { StudentStatusLabel } from "@/components/app/student-status";
import { TermLink } from "@/components/app/term-link";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { ClassRow } from "@/lib/classes";
import {
  CLASS_KIND_LABELS,
  CLASS_KINDS,
  gradeLabel,
  SCHOOL_GRADES,
  STUDENT_STATUS_LABELS,
} from "@/lib/config/school";
import type { StudentRow } from "@/lib/data/school";
import { formatDate } from "@/lib/dates";

const COLUMNS = [
  { key: "name", label: "이름" },
  { key: "grade", label: "학년" },
  { key: "regular", label: "정규반" },
  { key: "grammar", label: "문법반" },
  { key: "status", label: "상태" },
  { key: "enrolled", label: "등록일" },
] as const;
type SortKey = (typeof COLUMNS)[number]["key"];

const DEFAULTS = { q: "", class: "", grade: "", status: "enrolled", sort: "name", desc: "" };
type Filters = typeof DEFAULTS;
const STATUS_ORDER = Object.keys(STUDENT_STATUS_LABELS);

export function StudentTable({
  students,
  classes,
  canEdit,
}: {
  students: StudentRow[];
  classes: ClassRow[];
  canEdit: boolean;
}) {
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => {
    const initial = { ...DEFAULTS };
    for (const key of Object.keys(DEFAULTS) as (keyof Filters)[]) {
      initial[key] = searchParams.get(key) ?? DEFAULTS[key];
    }
    return initial;
  });

  // 상세 화면에 다녀와도 검색 조건이 남도록 주소에 함께 적는다.
  function update(change: Partial<Filters>) {
    const next = { ...filters, ...change };
    setFilters(next);
    const params = new URLSearchParams(window.location.search);
    for (const key of Object.keys(next) as (keyof Filters)[]) {
      if (next[key] === DEFAULTS[key]) params.delete(key);
      else params.set(key, next[key]);
    }
    const query = params.toString();
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }

  const classOrder = new Map(classes.map((item, index) => [item.id, index]));
  const orderOf = (id: string | null) => (id ? (classOrder.get(id) ?? Infinity) : Infinity);
  const compare: Record<SortKey, (a: StudentRow, b: StudentRow) => number> = {
    name: (a, b) => a.name.localeCompare(b.name, "ko"),
    grade: (a, b) => (a.school_grade ?? 99) - (b.school_grade ?? 99),
    regular: (a, b) => compareNumbers(orderOf(a.regular_class_id), orderOf(b.regular_class_id)),
    grammar: (a, b) => compareNumbers(orderOf(a.grammar_class_id), orderOf(b.grammar_class_id)),
    status: (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
    enrolled: (a, b) => a.enrolled_at.localeCompare(b.enrolled_at),
  };

  const keyword = filters.q.normalize("NFC").trim();
  const sortKey = filters.sort in compare ? (filters.sort as SortKey) : "name";
  const direction = filters.desc ? -1 : 1;
  const visible = students
    .filter(
      (student) =>
        student.name.includes(keyword) &&
        (filters.status === "all" || student.status === filters.status) &&
        (!filters.grade || String(student.school_grade) === filters.grade) &&
        (!filters.class ||
          (filters.class === "none"
            ? !student.regular_class_id
            : student.regular_class_id === filters.class ||
              student.grammar_class_id === filters.class)),
    )
    .sort((a, b) => direction * compare[sortKey](a, b));

  return (
    <>
      <div role="search" className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          type="search"
          aria-label="이름 검색"
          placeholder="이름 검색"
          value={filters.q}
          onChange={(event) => update({ q: event.target.value })}
          className="w-full sm:w-44"
        />
        <NativeSelect
          aria-label="반"
          value={filters.class}
          onChange={(event) => update({ class: event.target.value })}
        >
          <option value="">모든 반</option>
          <option value="none">정규반 미배정</option>
          {CLASS_KINDS.map((kind) => (
            <optgroup key={kind} label={CLASS_KIND_LABELS[kind]}>
              {classes
                .filter((item) => item.kind === kind && item.is_active)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="학년"
          value={filters.grade}
          onChange={(event) => update({ grade: event.target.value })}
        >
          <option value="">모든 학년</option>
          {SCHOOL_GRADES.map((grade) => (
            <option key={grade} value={grade}>
              {gradeLabel(grade)}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="재원상태"
          value={filters.status}
          onChange={(event) => update({ status: event.target.value })}
        >
          {Object.entries(STUDENT_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
          <option value="all">전체 상태</option>
        </NativeSelect>
        <p role="status" className="ml-auto text-base font-medium tabular-nums">
          {visible.length}명
        </p>
      </div>

      <DataTable>
        <thead>
          <tr>
            {COLUMNS.map(({ key, label }) => {
              const sorted = key === sortKey;
              const Icon = !sorted ? ArrowUpDown : filters.desc ? ArrowDown : ArrowUp;
              return (
                <Th
                  key={key}
                  className="px-0"
                  aria-sort={sorted ? (filters.desc ? "descending" : "ascending") : undefined}
                >
                  <button
                    type="button"
                    title={`${label} 순서로 보기`}
                    className="flex h-11 items-center gap-1.5 rounded-md px-2 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                    onClick={() => update({ sort: key, desc: sorted && !filters.desc ? "1" : "" })}
                  >
                    {label}
                    <Icon aria-hidden className="size-3.5" />
                  </button>
                </Th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {visible.map((student) => (
            <tr key={student.id} className="hover:bg-muted/60">
              <Td>
                <TermLink href={`/students/${student.id}`}>{student.name}</TermLink>
              </Td>
              <Td>{gradeLabel(student.school_grade)}</Td>
              <Td>{student.regular_class_name}</Td>
              <Td>{student.grammar_class_name}</Td>
              <Td>
                <StudentStatusLabel status={student.status} />
              </Td>
              <Td className="tabular-nums">{formatDate(student.enrolled_at)}</Td>
            </tr>
          ))}
          {visible.length === 0 && (
            <EmptyRow colSpan={COLUMNS.length}>
              {students.length === 0
                ? canEdit
                  ? "아직 학생이 없습니다. 오른쪽 위 [신입 등록]이나 [명단 붙여넣기]를 눌러 시작하세요."
                  : "아직 학생이 없습니다."
                : "조건에 맞는 학생이 없습니다. 위에서 이름이나 반, 상태를 바꿔 보세요."}
            </EmptyRow>
          )}
        </tbody>
      </DataTable>
    </>
  );
}

function compareNumbers(a: number, b: number): number {
  return a === b ? 0 : a < b ? -1 : 1;
}
