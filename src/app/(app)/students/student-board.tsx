"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { SaveMessage } from "@/components/app/form";
import { StudentStatusLabel } from "@/components/app/student-status";
import { TeacherBadge } from "@/components/app/teacher-badge";
import { TermLink } from "@/components/app/term-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { ClassRow } from "@/lib/classes";
import {
  CLASS_KIND_LABELS,
  CLASS_KINDS,
  gradeLabel,
  SCHOOL_GRADES,
  STUDENT_FIELD_LABELS,
  STUDENT_STATUS_LABELS,
  type StudentStatus,
} from "@/lib/config/school";
import type { StudentRow } from "@/lib/data/school";
import { cn } from "@/lib/utils";
import {
  moveStudents,
  saveStudentCell,
  setStudentStatus,
  undoWithdraw,
  withdrawStudents,
  type WithdrawUndo,
} from "./actions";
import { CareCell, ClassCell, SelectCell, TextCell } from "./student-cells";
import { UndoBar } from "./undo-bar";
import { AutosaveContext, useAutosave } from "./use-autosave";

const DEFAULTS = { q: "", class: "", grade: "", status: "current" };
type Filters = typeof DEFAULTS;

const COLUMNS = [
  { label: STUDENT_FIELD_LABELS.school_grade, width: "w-24" },
  { label: CLASS_KIND_LABELS.regular, width: "w-40" },
  { label: CLASS_KIND_LABELS.grammar, width: "w-32" },
  { label: STUDENT_FIELD_LABELS.phone, width: "w-38" },
  { label: STUDENT_FIELD_LABELS.mother_phone, width: "w-38" },
  { label: STUDENT_FIELD_LABELS.father_phone, width: "w-38" },
  { label: STUDENT_FIELD_LABELS.parent_code, width: "w-24" },
  { label: STUDENT_FIELD_LABELS.care_pickup, width: "w-48" },
  { label: "상태", width: "w-22" },
  { label: "반 이동", width: "w-20" },
];

type Box = { id: string; item: ClassRow | null; students: StudentRow[] };

/** 정규반마다 박스 하나. 칸을 고치면 저절로 저장한다. */
export function StudentBoard({
  students,
  classes,
  canEdit,
  today,
}: {
  students: StudentRow[];
  classes: ClassRow[];
  canEdit: boolean;
  today: string;
}) {
  const autosave = useAutosave();
  const [filters, update] = useFilters();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState("");
  const [undo, setUndo] = useState<{ message: string; data: WithdrawUndo } | null>(null);
  const closeUndo = useCallback(() => setUndo(null), []);

  const keyword = filters.q.normalize("NFC").trim();
  const visible = students.filter(
    (student) =>
      student.name.includes(keyword) &&
      (filters.status === "all" ||
        (filters.status === "current"
          ? student.status !== "withdrawn"
          : student.status === filters.status)) &&
      (!filters.grade || String(student.school_grade) === filters.grade) &&
      (!filters.class ||
        (filters.class === "none"
          ? !student.regular_class_id
          : student.regular_class_id === filters.class ||
            student.grammar_class_id === filters.class)),
  );
  const filtered = (Object.keys(DEFAULTS) as (keyof Filters)[]).some(
    (key) => filters[key].trim() !== DEFAULTS[key],
  );

  const members = Map.groupBy(visible, (student) => student.regular_class_id ?? "none");
  const boxes: Box[] = [
    ...classes
      .filter((item) => item.kind === "regular" && (item.is_active || members.has(item.id)))
      .map((item) => ({ id: item.id, item, students: members.get(item.id) ?? [] })),
    { id: "none", item: null, students: members.get("none") ?? [] },
  ].filter((box) => box.students.length > 0 || (box.item && !filtered));

  // 검색으로 가려진 학생은 고른 것으로 치지 않는다.
  const chosen = visible.filter((student) => picked.has(student.id));
  function pick(ids: string[], on: boolean) {
    const next = new Set(chosen.map((student) => student.id));
    for (const id of ids) if (on) next.add(id);
      else next.delete(id);
    setPicked(next);
  }

  function announce(message: string | null, failure: string | null = null) {
    setNotice(message);
    setError(failure);
  }

  async function move() {
    const to = classes.find((item) => item.id === target);
    if (!to) return;
    const result = await autosave.run("move", () =>
      moveStudents(
        chosen.map((student) => student.id),
        to.id,
      ),
    );
    if (!result.ok) return announce(null, result.message);
    setPicked(new Set());
    setTarget("");
    announce(
      result.data > 0
        ? `${result.data}명을 ${to.name} 반으로 옮겼습니다.`
        : `고른 학생은 이미 모두 ${to.name} 반입니다.`,
    );
  }

  async function withdraw(leaving: StudentRow[]) {
    const result = await autosave.run("withdraw", () =>
      withdrawStudents(leaving.map((student) => student.id)),
    );
    if (result.ok) {
      setPicked(new Set());
      announce(null);
      const others = leaving.length - 1;
      setUndo({
        message: `${leaving[0].name} 학생${others > 0 ? ` 외 ${others}명` : ""}을 퇴원 처리했습니다.`,
        data: result.data,
      });
    } else announce(null, result.message);
    return result;
  }

  async function restore() {
    if (!undo) return;
    const result = await autosave.run("undo", () => undoWithdraw(undo.data));
    setUndo(null);
    if (result.ok) announce("퇴원을 되돌렸습니다. 다니던 반도 그대로 돌아왔습니다.");
    else announce(null, result.message);
  }

  return (
    <AutosaveContext value={autosave}>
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
          <option value="none">정규반 없음</option>
          <ClassOptions classes={classes} />
        </NativeSelect>
        <NativeSelect
          aria-label="학년"
          value={filters.grade}
          onChange={(event) => update({ grade: event.target.value })}
        >
          <option value="">모든 학년</option>
          <GradeOptions />
        </NativeSelect>
        <NativeSelect
          aria-label="재원상태"
          value={filters.status}
          onChange={(event) => update({ status: event.target.value })}
        >
          <option value="current">재원 · 휴원</option>
          <StatusOptions />
          <option value="all">전체 상태</option>
        </NativeSelect>
        <p role="status" className="ml-auto text-base font-medium tabular-nums">
          {visible.length}명
        </p>
        {canEdit && (
          <div className="flex items-center gap-2">
            <p
              role="status"
              className={cn(
                "rounded-md px-2.5 py-1.5 text-sm font-medium",
                autosave.failures > 0 && !autosave.busy
                  ? "bg-notice text-notice-foreground"
                  : "bg-success text-success-foreground",
              )}
            >
              {autosave.busy
                ? "저장 중"
                : autosave.failures > 0
                  ? `저장 실패 ${autosave.failures}칸`
                  : "모두 저장됨"}
            </p>
            {autosave.failures > 0 && !autosave.busy && (
              <Button onClick={autosave.retryAll}>다시 저장</Button>
            )}
          </div>
        )}
      </div>

      {canEdit && chosen.length > 0 && (
        <div
          role="group"
          aria-label="고른 학생"
          className="sticky top-2 z-30 mb-4 flex flex-wrap items-center gap-2.5 rounded-xl border border-gold bg-notice px-4 py-3"
        >
          <p role="status" className="mr-2 font-semibold tabular-nums">
            {chosen.length}명 선택
          </p>
          <NativeSelect
            aria-label="옮길 반"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          >
            <option value="">옮길 반 고르기</option>
            <ClassOptions classes={classes} />
          </NativeSelect>
          <Button disabled={!target || autosave.busy} onClick={() => void move()}>
            다른 반으로 옮기기
          </Button>
          <Button
            variant="outline"
            disabled={autosave.busy}
            onClick={() => void withdraw(chosen.filter(({ status }) => status !== "withdrawn"))}
          >
            퇴원
          </Button>
          <Button variant="outline" className="sm:ml-auto" onClick={() => setPicked(new Set())}>
            선택 해제
          </Button>
        </div>
      )}
      <div className="mb-4 has-[>:only-child:empty]:hidden">
        <SaveMessage error={error} notice={notice} />
      </div>

      <div className="flex flex-col gap-5">
        {boxes.map((box) => (
          <ClassBox
            key={box.id}
            box={box}
            classes={classes}
            canEdit={canEdit}
            today={today}
            picked={picked}
            onPick={pick}
            onMoved={announce}
            onWithdraw={(student) => withdraw([student])}
          />
        ))}
        {boxes.length === 0 && (
          <p className="rounded-xl border bg-card px-6 py-10 text-center">
            {students.length > 0
              ? "조건에 맞는 학생이 없습니다. 위에서 이름이나 반, 상태를 바꿔 보세요."
              : "아직 반과 학생이 없습니다. [반 · 선생님 관리]에서 반을 먼저 만들어 주세요."}
          </p>
        )}
      </div>

      {undo && (
        <UndoBar
          message={undo.message}
          pending={autosave.busy}
          onUndo={() => void restore()}
          onClose={closeUndo}
        />
      )}
    </AutosaveContext>
  );
}

function ClassBox({
  box: { id, item, students },
  classes,
  canEdit,
  today,
  picked,
  onPick,
  onMoved,
  onWithdraw,
}: {
  box: Box;
  classes: ClassRow[];
  canEdit: boolean;
  today: string;
  picked: ReadonlySet<string>;
  onPick: (ids: string[], on: boolean) => void;
  onMoved: (message: string) => void;
  onWithdraw: (student: StudentRow) => ReturnType<typeof withdrawStudents>;
}) {
  const name = item?.name ?? "정규반 없음";
  const paused = students.filter((student) => student.status === "paused").length;
  const ids = students.map((student) => student.id);
  const all = ids.length > 0 && ids.every((student) => picked.has(student));
  return (
    <section
      aria-labelledby={`box-${id}`}
      className="overflow-hidden rounded-xl border-2 border-input bg-card"
    >
      <div className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1 border-b bg-muted px-4 py-1.5">
        <h2 id={`box-${id}`} className="font-heading text-lg font-semibold">
          {item ? (
            <TermLink
              plain
              href={`/classes/${id}`}
              className="inline-flex min-h-10 items-center hover:text-link"
            >
              {name}
            </TermLink>
          ) : (
            name
          )}
        </h2>
        {item && <TeacherBadge name={item.teacher_name} role={item.teacher_role} />}
        <p className="ml-auto text-sm font-medium tabular-nums">
          학생 {students.length}명{paused > 0 && ` (휴원 ${paused}명)`}
        </p>
      </div>
      {students.length === 0 ? (
        <p className="px-4 py-4 text-sm">아직 학생이 없습니다.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full table-fixed border-separate border-spacing-0 text-sm whitespace-nowrap">
            <thead>
              <tr>
                {canEdit && (
                  <th scope="col" className="sticky left-0 z-10 w-12 bg-card p-0">
                    <Checkbox
                      label={`${name} 모두 고르기`}
                      checked={all}
                      onChange={(on) => onPick(ids, on)}
                    />
                  </th>
                )}
                <Head className={cn("sticky z-10 w-32 bg-card", canEdit ? "left-12" : "left-0")}>
                  {STUDENT_FIELD_LABELS.name}
                </Head>
                {COLUMNS.map((column) => (
                  <Head key={column.label} className={column.width}>
                    {column.label}
                  </Head>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <StudentLine
                  key={student.id}
                  student={student}
                  classes={classes}
                  canEdit={canEdit}
                  today={today}
                  checked={picked.has(student.id)}
                  onPick={(on) => onPick([student.id], on)}
                  onMoved={onMoved}
                  onWithdraw={() => onWithdraw(student)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function StudentLine({
  student,
  classes,
  canEdit,
  today,
  checked,
  onPick,
  onMoved,
  onWithdraw,
}: {
  student: StudentRow;
  classes: ClassRow[];
  canEdit: boolean;
  today: string;
  checked: boolean;
  onPick: (on: boolean) => void;
  onMoved: (message: string) => void;
  onWithdraw: () => ReturnType<typeof withdrawStudents>;
}) {
  const sticky = cn("sticky z-10", checked ? "bg-notice" : "bg-card");
  const history = (
    <TermLink
      href={`/students/${student.id}`}
      aria-label={`${student.name} 반 이동 이력`}
      className="inline-flex min-h-10 items-center"
    >
      이력
    </TermLink>
  );
  if (!canEdit) {
    const care =
      student.care_pickup &&
      ["픽업", student.care_school, student.care_phone, student.care_extension]
        .filter(Boolean)
        .join(" · ");
    return (
      <tr>
        <Cell className={cn(sticky, "left-0 truncate text-base font-semibold")}>
          {student.name}
        </Cell>
        <Cell>{gradeLabel(student.school_grade)}</Cell>
        <Cell>{student.regular_class_name}</Cell>
        <Cell>{student.grammar_class_name}</Cell>
        <Cell className="tabular-nums">{student.phone}</Cell>
        <Cell className="tabular-nums">{student.mother_phone}</Cell>
        <Cell className="tabular-nums">{student.father_phone}</Cell>
        <Cell className="tabular-nums">{student.parent_code}</Cell>
        <Cell className="whitespace-normal">{care}</Cell>
        <Cell>
          <StudentStatusLabel status={student.status} />
        </Cell>
        <Cell>{history}</Cell>
      </tr>
    );
  }
  return (
    <tr className={cn(checked && "bg-notice")}>
      <td className={cn(sticky, "left-0 border-t border-border-soft p-0")}>
        <Checkbox label={`${student.name} 고르기`} checked={checked} onChange={onPick} />
      </td>
      <Cell className={cn(sticky, "left-12")}>
        <TextCell student={student} field="name" />
      </Cell>
      <Cell>
        <SelectCell
          cellKey={`${student.id}.school_grade`}
          label={`${student.name} 학년`}
          value={String(student.school_grade ?? "")}
          save={(value, expected) =>
            saveStudentCell({ id: student.id, field: "school_grade", value, expected })
          }
        >
          <option value="">–</option>
          <GradeOptions />
        </SelectCell>
      </Cell>
      <Cell>
        <ClassCell
          student={student}
          kind="regular"
          classes={classes}
          today={today}
          onMoved={onMoved}
        />
      </Cell>
      <Cell>
        <ClassCell
          student={student}
          kind="grammar"
          classes={classes}
          today={today}
          onMoved={onMoved}
        />
      </Cell>
      <Cell>
        <TextCell student={student} field="phone" />
      </Cell>
      <Cell>
        <TextCell student={student} field="mother_phone" />
      </Cell>
      <Cell>
        <TextCell student={student} field="father_phone" />
      </Cell>
      <Cell>
        <TextCell student={student} field="parent_code" />
      </Cell>
      <Cell>
        <CareCell student={student} />
      </Cell>
      <Cell>
        <SelectCell
          cellKey={`${student.id}.status`}
          label={`${student.name} 상태`}
          value={student.status}
          save={async (value, expected) => {
            if (value !== "withdrawn") {
              return setStudentStatus({
                studentId: student.id,
                status: value as StudentStatus,
                expectedStatus: expected as StudentStatus,
                date: today,
              });
            }
            const result = await onWithdraw();
            return result.ok ? { ok: true, data: undefined } : result;
          }}
        >
          <StatusOptions />
        </SelectCell>
      </Cell>
      <Cell>{history}</Cell>
    </tr>
  );
}

function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="flex h-13 w-12 cursor-pointer items-center justify-center">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-5 accent-primary"
      />
    </label>
  );
}

const Head = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <th
    scope="col"
    className={cn("h-10 px-1.5 text-left text-sm font-medium text-secondary-foreground", className)}
  >
    {children}
  </th>
);

const Cell = ({ className, children }: { className?: string; children?: React.ReactNode }) => (
  <td className={cn("h-13 border-t border-border-soft px-1.5 py-1", className)}>{children}</td>
);

const GradeOptions = () =>
  SCHOOL_GRADES.map((grade) => (
    <option key={grade} value={grade}>
      {gradeLabel(grade)}
    </option>
  ));

const StatusOptions = () =>
  Object.entries(STUDENT_STATUS_LABELS).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));

const ClassOptions = ({ classes }: { classes: ClassRow[] }) =>
  CLASS_KINDS.map((kind) => (
    <optgroup key={kind} label={CLASS_KIND_LABELS[kind]}>
      {classes
        .filter((item) => item.kind === kind && item.is_active)
        .map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
    </optgroup>
  ));

/** 이력 화면에 다녀와도 검색 조건이 남도록 주소에 함께 적는다. */
function useFilters() {
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => {
    const initial = { ...DEFAULTS };
    for (const key of Object.keys(DEFAULTS) as (keyof Filters)[]) {
      initial[key] = searchParams.get(key) ?? DEFAULTS[key];
    }
    return initial;
  });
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
  return [filters, update] as const;
}
