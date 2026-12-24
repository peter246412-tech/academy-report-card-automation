"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DataTable, Td, Th } from "@/components/app/data-table";
import { Field, SaveMessage, useSave } from "@/components/app/form";
import { Card, Section } from "@/components/app/page-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  AS_WRITTEN,
  checkDraft,
  findStudent,
  parseRequest,
  toDraft,
  type DraftClass,
  type DraftStudent,
  type ParsedRequest,
  type RosterClass,
  type RosterStudent,
} from "@/lib/writing/request";
import { parseRange, rangeLabel } from "@/lib/writing/units";
import { cn } from "@/lib/utils";
import { saveWritingTest } from "./actions";

const MODES = { paste: "받은 글 붙여넣기", direct: "반 골라 직접 넣기" } as const;
const TEXTAREA =
  "w-full rounded-lg border border-input bg-card px-3.5 py-2 text-base outline-none focus-visible:border-gold focus-visible:ring-3 focus-visible:ring-gold/30 md:text-sm";

/** 학생과 범위를 넣고 확인한 뒤 출제한다. test가 있으면 그 시험지에 학생을 더한다. */
export function DraftForm({
  termId,
  test,
  classes,
  students,
  units,
}: {
  termId: string;
  test?: { id: string; title: string; studentIds: string[] };
  classes: RosterClass[];
  students: RosterStudent[];
  units: string[];
}) {
  const router = useRouter();
  const { pending, error, save } = useSave();
  const [title, setTitle] = useState(test?.title ?? "");
  const [mode, setMode] = useState<keyof typeof MODES>("paste");
  const [text, setText] = useState("");
  const [notes, setNotes] = useState<Pick<ParsedRequest, "repeated" | "unclear"> | null>(null);
  const [draft, setDraft] = useState<DraftClass[]>([]);
  const [directClass, setDirectClass] = useState("");
  const [directRange, setDirectRange] = useState("");

  const existing = useMemo(() => new Set(test?.studentIds), [test]);
  const issues = useMemo(
    () => checkDraft(draft, students, units, existing),
    [draft, students, units, existing],
  );
  const total = draft.reduce((sum, item) => sum + item.students.length, 0) - issues.kept.size;
  const problems = issues.classes.size + issues.students.size;

  function organize() {
    const parsed = parseRequest(text);
    setNotes(parsed);
    setDraft(toDraft(parsed.classes, classes, students));
  }

  function addClass() {
    const item = classes.find((candidate) => candidate.id === directClass);
    if (!item) return;
    const key = `direct-${item.id}`;
    setDraft([
      ...draft.filter((other) => other.key !== key),
      {
        key,
        name: item.name,
        classId: item.id,
        mismatch: null,
        headcount: null,
        reading: "",
        students: students
          .filter((student) => student.regular_class_id === item.id)
          .map((student) => ({
            key: `${key}-${student.id}`,
            name: student.name,
            studentId: student.id,
            range: directRange,
          })),
      },
    ]);
    setDirectClass("");
  }

  const changeClass = (key: string, change: (item: DraftClass) => DraftClass) =>
    setDraft(draft.map((item) => (item.key === key ? change(item) : item)));
  const changeStudent = (item: DraftClass, key: string, change: Partial<DraftStudent>) =>
    changeClass(item.key, (current) => ({
      ...current,
      students: current.students.map((student) =>
        student.key === key ? { ...student, ...change } : student,
      ),
    }));

  function submit() {
    const known = (value: string | null) => (value === AS_WRITTEN ? null : value);
    save(
      () =>
        saveWritingTest({
          testId: test?.id ?? null,
          termId,
          title,
          classes: draft
            .map((item) => ({
              classId: known(item.classId),
              name: item.name,
              reading: item.reading,
              students: item.students
                .filter((student) => !issues.kept.has(student.key))
                .map((student) => ({
                  studentId: known(student.studentId),
                  name: student.name,
                  range: student.range,
                })),
            }))
            .filter((item) => item.students.length > 0),
        }),
      (id) => router.push(`/exam-papers/writing/${id}?term=${termId}`),
    );
  }

  return (
    <div className="flex flex-col gap-9">
      <Card className="flex flex-col gap-5">
        {!test && (
          <Field label="시험명" hint="PDF 파일 이름에 쓰입니다. 시험지에는 인쇄되지 않습니다.">
            {(id) => (
              <Input
                id={id}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="예: Alpha 10월 Mid-term"
                maxLength={100}
                autoComplete="off"
                className="max-w-md"
              />
            )}
          </Field>
        )}
        <div role="group" aria-label="넣는 방법" className="flex flex-wrap gap-2">
          {(Object.keys(MODES) as (keyof typeof MODES)[]).map((value) => (
            <Choice key={value} pressed={value === mode} onClick={() => setMode(value)}>
              {MODES[value]}
            </Choice>
          ))}
        </div>
        {mode === "paste" ? (
          <>
            <Field label="원장님이 보낸 글을 그대로 붙여넣으세요">
              {(id) => (
                <textarea
                  id={id}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  rows={draft.length > 0 ? 5 : 12}
                  spellCheck={false}
                  placeholder={"<Beginner1> 4명\n홍길동 1-1,2"}
                  className={TEXTAREA}
                />
              )}
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" size="lg" disabled={!text.trim()} onClick={organize}>
                {draft.length > 0 ? "다시 표로 정리하기" : "표로 정리하기"}
              </Button>
              {draft.length > 0 && (
                <p className="text-sm">다시 정리하면 아래 표에서 고친 내용은 사라집니다.</p>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <Field label="반">
              {(id) => (
                <NativeSelect
                  id={id}
                  value={directClass}
                  onChange={(event) => setDirectClass(event.target.value)}
                  className="w-52"
                >
                  <option value="">반 고르기</option>
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field label="반 기본 범위">
              {(id) => (
                <Input
                  id={id}
                  value={directRange}
                  onChange={(event) => setDirectRange(event.target.value)}
                  placeholder="예: 1-1,2"
                  autoComplete="off"
                  className="w-44"
                />
              )}
            </Field>
            <Button variant="outline" size="lg" disabled={!directClass} onClick={addClass}>
              반 학생 넣기
            </Button>
          </div>
        )}
      </Card>

      {notes && notes.repeated.length + notes.unclear.length > 0 && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl border border-notice-border bg-notice px-5 py-4"
        >
          {notes.repeated.length > 0 && (
            <p>
              똑같이 두 번 적힌 반은 한 번만 넣었습니다: <b>{notes.repeated.join(", ")}</b>
            </p>
          )}
          {notes.unclear.length > 0 && (
            <div>
              <p>
                무슨 뜻인지 알 수 없어 넣지 않은 줄입니다. 필요하면 글을 고쳐 다시 정리해 주세요.
              </p>
              <ul className="mt-1 list-disc pl-5 text-sm">
                {notes.unclear.map((item) => (
                  <li key={item.line}>
                    {item.line}번째 줄: {item.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {notes && draft.length === 0 && (
        <p role="alert" className="rounded-lg bg-notice px-4 py-3 text-notice-foreground">
          반을 찾지 못했습니다. 반 이름이 {"<Beginner1>"}처럼 꺾쇠 안에 있는지 확인해 주세요.
        </p>
      )}

      {draft.length > 0 && (
        <Section
          title="학생과 범위 확인"
          aside={`${draft.length}개 반`}
          action={
            <div className="flex flex-wrap items-center gap-3">
              {problems > 0 && (
                <p
                  role="status"
                  className="rounded-md bg-notice px-2.5 py-1.5 text-sm font-medium text-notice-foreground"
                >
                  확인할 곳 {problems}곳
                </p>
              )}
              <Button
                size="lg"
                disabled={pending || problems > 0 || total === 0 || !title.trim()}
                onClick={submit}
              >
                {pending ? "출제하는 중" : `${total}명 출제하기`}
              </Button>
            </div>
          }
        >
          <SaveMessage error={error} />
          {!title.trim() && (
            <p className="mb-3 text-sm">위에서 시험명을 적어야 출제할 수 있습니다.</p>
          )}
          <div className="mt-3 flex flex-col gap-7">
            {draft.map((item) => (
              <ClassTable
                key={item.key}
                item={item}
                classes={classes}
                students={students}
                classIssues={issues.classes.get(item.key) ?? []}
                studentIssues={issues.students}
                kept={issues.kept}
                onLinkClass={(classId) =>
                  changeClass(item.key, (current) => ({
                    ...current,
                    classId: classId || null,
                    students: current.students.map((student) => ({
                      ...student,
                      studentId: classId
                        ? findStudent(student.name, classId, students)
                        : student.studentId,
                    })),
                  }))
                }
                onRemoveClass={() => setDraft(draft.filter((other) => other.key !== item.key))}
                onChangeStudent={(key, change) => changeStudent(item, key, change)}
                onRemoveStudent={(key) =>
                  changeClass(item.key, (current) => ({
                    ...current,
                    students: current.students.filter((student) => student.key !== key),
                  }))
                }
              />
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

function ClassTable({
  item,
  classes,
  students,
  classIssues,
  studentIssues,
  kept,
  onLinkClass,
  onRemoveClass,
  onChangeStudent,
  onRemoveStudent,
}: {
  item: DraftClass;
  classes: RosterClass[];
  students: RosterStudent[];
  classIssues: string[];
  studentIssues: Map<string, string[]>;
  kept: Set<string>;
  onLinkClass: (classId: string) => void;
  onRemoveClass: () => void;
  onChangeStudent: (key: string, change: Partial<DraftStudent>) => void;
  onRemoveStudent: (key: string) => void;
}) {
  // 처음부터 반을 찾았으면 고를 칸을 보여주지 않는다. 한 번 보여준 칸은 고른 뒤에도 남긴다.
  const [asked] = useState(item.classId === null);
  const nameOf = (id: string | null) => classes.find((known) => known.id === id)?.name;
  const name = nameOf(item.classId) ?? item.name;
  const wrongCount = item.headcount !== null && item.headcount !== item.students.length;
  return (
    <section aria-label={name}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-lg font-semibold">
            {name} <span className="text-base font-normal">{item.students.length}명</span>
          </h3>
          {asked && (
            <NativeSelect
              aria-label={`${item.name} 반 고르기`}
              value={item.classId ?? ""}
              onChange={(event) => onLinkClass(event.target.value)}
              className="w-60"
            >
              <option value="">반 고르기</option>
              {classes.map((known) => (
                <option key={known.id} value={known.id}>
                  {known.name}
                </option>
              ))}
              <option value={AS_WRITTEN}>‘{item.name}’ 그대로 쓰기</option>
            </NativeSelect>
          )}
          {classIssues.map((issue) => (
            <Flag key={issue}>{issue}</Flag>
          ))}
          {wrongCount && (
            <Flag>
              글에는 {item.headcount}명인데 {item.students.length}명을 읽었습니다
            </Flag>
          )}
        </div>
        <Button variant="outline" aria-label={`${name} 반 빼기`} onClick={onRemoveClass}>
          반 빼기
        </Button>
      </div>
      {item.mismatch && (
        <div
          role="group"
          aria-label={`${item.name} 반 확인`}
          className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-notice-border bg-notice px-5 py-3"
        >
          <p>
            요청글의 <b>{nameOf(item.mismatch.written) ?? item.name}</b> 학생들이 명단에서는{" "}
            <b>{nameOf(item.mismatch.roster)}</b> 학생입니다. 명단의 반으로 바꿀까요?
          </p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["명단 반으로", item.mismatch.roster],
                ["요청글 그대로", item.mismatch.written ?? AS_WRITTEN],
              ] as const
            ).map(([label, classId]) => (
              <Choice
                key={label}
                pressed={item.classId === classId}
                onClick={() => onLinkClass(classId)}
              >
                {label}
              </Choice>
            ))}
          </div>
        </div>
      )}
      <DataTable>
        <thead>
          <tr>
            <Th className="w-44">이름</Th>
            <Th className="w-48">범위</Th>
            <Th className="w-32">시험지 표시</Th>
            <Th>확인할 내용</Th>
            <Th>
              <span className="sr-only">빼기</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {item.students.map((student) => {
            const issues = studentIssues.get(student.key) ?? [];
            const range = parseRange(student.range);
            return (
              <tr key={student.key} className={cn(issues.length > 0 && "bg-notice")}>
                <Td className="text-base font-semibold">{student.name}</Td>
                {kept.has(student.key) ? (
                  <Td colSpan={3}>이미 이 시험지에 있어 지금 문항을 그대로 둡니다.</Td>
                ) : (
                  <>
                    <Td>
                      <Input
                        aria-label={`${student.name} 범위`}
                        value={student.range}
                        onChange={(event) =>
                          onChangeStudent(student.key, { range: event.target.value })
                        }
                        autoComplete="off"
                        className="w-40"
                      />
                    </Td>
                    <Td className="tabular-nums">{range ? rangeLabel(range) : "–"}</Td>
                    <Td className="whitespace-normal">
                      <StudentLink
                        student={student}
                        classId={item.classId}
                        students={students}
                        onChange={(change) => onChangeStudent(student.key, change)}
                      />
                      {issues.length > 0 && (
                        <p className="py-1 font-medium text-notice-foreground">
                          {issues.join(" · ")}
                        </p>
                      )}
                    </Td>
                  </>
                )}
                <Td className="text-right">
                  <Button
                    variant="outline"
                    aria-label={`${student.name} 빼기`}
                    onClick={() => onRemoveStudent(student.key)}
                  >
                    빼기
                  </Button>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </DataTable>
      {item.reading && (
        <p className="mt-2 text-sm whitespace-pre-line">
          <b className="font-medium">따로 저장하는 리딩·리스닝 범위</b>
          {"\n"}
          {item.reading}
        </p>
      )}
    </section>
  );
}

/** 명단에서 못 찾은 이름을 누구로 할지 사람이 고른다. */
function StudentLink({
  student,
  classId,
  students,
  onChange,
}: {
  student: DraftStudent;
  classId: string | null;
  students: RosterStudent[];
  onChange: (change: Partial<DraftStudent>) => void;
}) {
  const [written] = useState(student.name);
  const chosen = students.find((known) => known.id === student.studentId);
  if (chosen && chosen.regular_class_id === classId && written === student.name) return null;
  const same = students.filter((known) => known.name === written);
  const others = students.filter(
    (known) => known.regular_class_id === classId && known.name !== written,
  );
  const option = (known: RosterStudent) => (
    <option key={known.id} value={known.id}>
      {known.name} ({known.regular_class_name ?? "반 없음"})
    </option>
  );
  return (
    <NativeSelect
      aria-label={`${written} 학생 고르기`}
      value={student.studentId ?? ""}
      onChange={(event) => {
        const id = event.target.value;
        onChange({
          studentId: id || null,
          name: students.find((known) => known.id === id)?.name ?? written,
        });
      }}
      className="my-1.5 w-64"
    >
      <option value="">누구인지 고르기</option>
      {same.map(option)}
      {others.map(option)}
      <option value={AS_WRITTEN}>명단에 없는 ‘{written}’ 그대로 쓰기</option>
    </NativeSelect>
  );
}

/** 여럿 가운데 하나를 고르는 버튼. 고른 것은 금색 테두리로 표시한다. */
function Choice({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "flex h-11 items-center rounded-full border px-4 text-sm transition-colors md:h-10",
        pressed
          ? "border-gold bg-notice font-semibold"
          : "bg-card text-secondary-foreground hover:border-gold",
      )}
    >
      {children}
    </button>
  );
}

function Flag({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-sm bg-notice px-1.5 py-0.5 text-sm font-medium text-notice-foreground">
      {children}
    </span>
  );
}
