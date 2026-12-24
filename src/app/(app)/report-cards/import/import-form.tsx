"use client";

import { useMemo, useState } from "react";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { Field, SaveMessage, useSave } from "@/components/app/form";
import { Section } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { ClassRow } from "@/lib/classes";
import { SUBJECT_LABELS, SUBJECTS } from "@/lib/config/report";
import { CLASS_KIND_LABELS } from "@/lib/config/school";
import {
  planImport,
  type ImportChoice,
  type ImportPlan,
  type ImportStudent,
  type PlannedRow,
} from "@/lib/import-plan";
import type { ExamClassRow, ReportCardRow } from "@/lib/report-cards";
import { parseScoreCsv, type ScoreImport } from "@/lib/score-import";
import { cn } from "@/lib/utils";
import { importScores, type ImportInput } from "../actions";

const STATUS_LABELS: Record<PlannedRow["status"], string> = {
  existing: "기존 학생",
  new: "새 학생",
  choose: "확인 필요",
  skip: "건너뜀",
  error: "오류",
};

/** 구글 시트는 UTF-8, 엑셀에서 저장한 CSV는 CP949일 수 있다. */
async function readText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("euc-kr").decode(buffer);
  }
}

export function ImportForm({
  examId,
  termStart,
  students,
  classes,
  levels,
  cards,
  examClasses,
}: {
  examId: string;
  termStart: string;
  students: ImportStudent[];
  classes: ClassRow[];
  levels: { id: string; name: string }[];
  cards: ReportCardRow[];
  examClasses: ExamClassRow[];
}) {
  const [file, setFile] = useState<{ name: string; data: ScoreImport } | null>(null);
  const [choices, setChoices] = useState<Record<number, ImportChoice>>({});
  const [overwrite, setOverwrite] = useState(false);
  const [enrolledAt, setEnrolledAt] = useState(termStart);
  const [done, setDone] = useState<string | null>(null);
  const { pending, error, save } = useSave();

  const plan = useMemo(
    () =>
      planImport({
        rows: file?.data.rows ?? [],
        students,
        classes,
        levels,
        cards,
        examClasses,
        choices,
      }),
    [file, students, classes, levels, cards, examClasses, choices],
  );
  const count = (status: PlannedRow["status"]) =>
    plan.rows.filter((item) => item.status === status).length;
  const ready = plan.rows.filter((item) => item.status === "existing" || item.status === "new");
  const blocked = count("choose") + count("error");
  const differs = plan.rows.reduce((sum, item) => sum + item.differs, 0);
  // 확인할 줄을 먼저 보여준다.
  const ordered = [...plan.rows].sort(
    (a, b) => Number(needsAttention(b)) - Number(needsAttention(a)) || a.row.line - b.row.line,
  );

  async function onFile(input: HTMLInputElement) {
    const selected = input.files?.[0];
    if (!selected) return;
    setDone(null);
    setChoices({});
    setFile({ name: selected.name, data: parseScoreCsv(await readText(selected)) });
    // 고친 파일을 같은 이름으로 다시 골라도 읽는다.
    input.value = "";
  }

  if (done) {
    return (
      <div className="flex flex-col items-start gap-5">
        <SaveMessage error={null} notice={done} />
        <TermLink plain href={`/report-cards?exam=${examId}`} className={buttonVariants({ size: "lg" })}>
          성적표 작성으로
        </TermLink>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <div className="flex flex-wrap items-center gap-4">
          <label
            className={cn(
              buttonVariants({ variant: file ? "outline" : "default", size: "lg" }),
              "cursor-pointer focus-within:ring-3 focus-within:ring-ring/50",
            )}
          >
            {file ? "다른 파일 고르기" : "CSV 파일 고르기"}
            <input
              type="file"
              accept=".csv,text/csv"
              aria-label="성적 CSV 파일"
              className="sr-only"
              onChange={(event) => void onFile(event.target)}
            />
          </label>
          {file && <p className="text-sm text-muted-foreground">{file.name}</p>}
        </div>
        {!file && (
          <p className="mt-3 text-sm text-muted-foreground">
            구글 시트의 ‘성적입력’ 탭에서 파일 → 다운로드 → 쉼표로 구분된 값(.csv)으로 받은 파일을
            골라 주세요.
          </p>
        )}
      </div>

      {file && file.data.missingColumns.length > 0 && (
        <SaveMessage
          error={`필요한 열이 없습니다: ${file.data.missingColumns.join(", ")}. ‘성적입력’ 탭을 받은 파일인지 확인해 주세요.`}
        />
      )}

      {file && file.data.missingColumns.length === 0 && (
        <>
          <Section title="미리보기" aside={`${plan.rows.length}명`}>
            <p className="mb-4 text-sm tabular-nums">
              기존 학생 {count("existing")}명 · 새 학생 {count("new")}명 · 확인 필요{" "}
              {count("choose")}명 · 오류 {count("error")}명
              {count("skip") > 0 && ` · 건너뜀 ${count("skip")}명`}
            </p>
            <PlanSummary plan={plan} />
            <DataTable>
              <thead>
                <tr>
                  <Th className="text-right">줄</Th>
                  <Th>이름</Th>
                  <Th>반</Th>
                  <Th>문법반</Th>
                  {SUBJECTS.map((subject) => (
                    <Th key={subject} className="text-right">
                      {SUBJECT_LABELS[subject]}
                    </Th>
                  ))}
                  <Th className="text-right">코멘트</Th>
                  <Th className="pl-6">확인</Th>
                </tr>
              </thead>
              <tbody>
                {ordered.map((item) => (
                  <tr key={item.row.line}>
                    <Td className="text-right text-muted-foreground tabular-nums">
                      {item.row.line}
                    </Td>
                    <Td className="font-medium">{item.row.name}</Td>
                    <Td>{item.className}</Td>
                    <Td className="text-muted-foreground">{item.row.grammarClassName}</Td>
                    {SUBJECTS.map((subject) => (
                      <Td key={subject} className="text-right tabular-nums">
                        {item.row.subjects[subject].score}
                      </Td>
                    ))}
                    <Td className="text-right tabular-nums">
                      {SUBJECTS.filter((subject) => item.row.subjects[subject].comment).length}
                    </Td>
                    <Td className="py-2 pl-6 whitespace-normal">
                      <RowStatus
                        item={item}
                        choice={choices[item.row.line]}
                        onChoose={(choice) => setChoices({ ...choices, [item.row.line]: choice })}
                      />
                    </Td>
                  </tr>
                ))}
                {plan.rows.length === 0 && <EmptyRow colSpan={10}>학생이 없는 파일입니다.</EmptyRow>}
              </tbody>
            </DataTable>
          </Section>

          <div className="flex flex-col items-start gap-4 border-t pt-6">
            {differs > 0 && (
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={overwrite}
                  onChange={(event) => setOverwrite(event.target.checked)}
                  className="size-4 accent-primary"
                />
                이미 입력된 값과 다른 {differs}칸을 CSV 값으로 바꾸기
              </label>
            )}
            {count("new") > 0 && (
              <Field label="새 학생 등록일">
                {(id) => (
                  <Input
                    id={id}
                    type="date"
                    value={enrolledAt}
                    onChange={(event) => setEnrolledAt(event.target.value)}
                    className="w-44"
                    required
                  />
                )}
              </Field>
            )}
            {blocked > 0 && (
              <p className="text-sm text-notice-foreground">
                확인이 필요하거나 오류가 있는 {blocked}명을 정리하면 저장할 수 있습니다. 오류는
                시트에서 고친 뒤 파일을 다시 골라 주세요.
              </p>
            )}
            <SaveMessage error={error} />
            <Button
              size="lg"
              disabled={pending || blocked > 0 || ready.length === 0}
              onClick={() =>
                save(
                  () => importScores(toInput(plan, ready, { examId, enrolledAt, overwrite })),
                  (result) =>
                    setDone(
                      `${result.cards}명의 성적을 저장했습니다. 새로 등록한 학생은 ${result.new_students}명입니다.`,
                    ),
                )
              }
            >
              {pending ? "저장하는 중" : `${ready.length}명 저장`}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

const needsAttention = (item: PlannedRow) =>
  item.canChoose || item.status === "error" || item.warnings.length > 0;

function PlanSummary({ plan }: { plan: ImportPlan }) {
  if (plan.newClasses.length === 0 && plan.examClasses.length === 0) return null;
  return (
    <dl className="mb-5 flex flex-col gap-3 rounded-xl border bg-card px-5 py-4 text-sm">
      {plan.newClasses.length > 0 && (
        <div>
          <dt className="font-medium">함께 만들 반 {plan.newClasses.length}개</dt>
          <dd className="mt-1 text-secondary-foreground">
            {plan.newClasses
              .map((item) =>
                [
                  item.kind === "grammar" ? `${CLASS_KIND_LABELS.grammar} ${item.name}` : item.name,
                  item.days,
                  item.timeSlot,
                ]
                  .filter(Boolean)
                  .join(" "),
              )
              .join(", ")}
          </dd>
        </div>
      )}
      {plan.examClasses.length > 0 && (
        <div>
          <dt className="font-medium">CSV에 점수가 있는 과목으로 정한 평가 과목</dt>
          <dd className="mt-1 text-secondary-foreground">
            <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {plan.examClasses.map((item) => (
                <li key={item.className}>
                  {item.className}: {item.subjects.map((subject) => SUBJECT_LABELS[subject]).join(", ")}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
    </dl>
  );
}

function RowStatus({
  item,
  choice,
  onChoose,
}: {
  item: PlannedRow;
  choice: ImportChoice | undefined;
  onChoose: (choice: ImportChoice) => void;
}) {
  const alert = item.status === "error" || item.status === "choose";
  return (
    <div className="flex flex-col items-start gap-1.5">
      <span
        className={cn(alert && "rounded-sm bg-notice px-1.5 py-0.5 text-notice-foreground")}
      >
        {STATUS_LABELS[item.status]}
      </span>
      {item.canChoose && (
        <NativeSelect
          aria-label={`${item.row.line}번째 줄 ${item.row.name} 학생 확인`}
          value={choice ?? ""}
          onChange={(event) => onChoose(event.target.value)}
          className="w-56"
        >
          <option value="" disabled>
            어느 학생인지 골라 주세요
          </option>
          {item.candidates.map((student) => (
            <option key={student.id} value={student.id}>
              기존 {student.name} ({student.regular_class_name ?? "미배정"})
            </option>
          ))}
          <option value="new">새 학생으로 등록</option>
          <option value="skip">가져오지 않기</option>
        </NativeSelect>
      )}
      {[...item.errors, ...item.warnings].map((message) => (
        <span key={message} className="text-xs text-notice-foreground">
          {message}
        </span>
      ))}
      {item.differs > 0 && (
        <span className="text-xs text-muted-foreground">이미 입력된 값과 {item.differs}칸 다름</span>
      )}
    </div>
  );
}

function toInput(
  plan: ImportPlan,
  rows: PlannedRow[],
  options: { examId: string; enrolledAt: string; overwrite: boolean },
): ImportInput {
  return {
    ...options,
    newClasses: plan.newClasses.map((item) => ({
      kind: item.kind,
      name: item.name,
      level_id: item.levelId,
      days: item.days,
      time_slot: item.timeSlot,
    })),
    examClasses: plan.examClasses.map((item) => ({
      class_name: item.className,
      subjects: item.subjects,
    })),
    rows: rows.map(({ row, className, studentId }) => ({
      student_id: studentId,
      name: row.name,
      legacy_id: row.legacyId,
      school_grade: row.schoolGrade,
      class_name: className,
      grammar_class_name: row.grammarClassName,
      vocab_book: row.books.vocab,
      wg_book: row.books.wg,
      rl_book: row.books.rl,
      rating_vocabulary: row.ratings.vocabulary,
      rating_homework: row.ratings.homework,
      rating_participation: row.ratings.participation,
      subjects: row.subjects,
    })),
  };
}
