"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { bookListId } from "@/components/app/book-lists";
import { TermLink } from "@/components/app/term-link";
import { Button } from "@/components/ui/button";
import { RATINGS, SUBJECT_LABELS, type Subject } from "@/lib/config/report";
import { gradeLabel, SCHOOL_GRADES } from "@/lib/config/school";
import type { AverageRow, CellField, ReportCardRow } from "@/lib/report-cards";
import { SaveMessage, useSave } from "@/components/app/form";
import { setCardTarget } from "../../actions";
import { cn } from "@/lib/utils";
import { CellGrid, type GridColumn } from "./cell-grid";
import { CommentList } from "./comment-list";
import { useCells, type CellIssue } from "./use-cells";

const TABS = { scores: "점수 · 평가", comments: "코멘트", details: "학년 · 교재" } as const;
type Tab = keyof typeof TABS;

const RATING_OPTIONS = [
  { value: "", label: "–" },
  ...RATINGS.map((rating) => ({ value: rating, label: rating })),
];
const GRADE_OPTIONS = [
  { value: "", label: "–" },
  ...SCHOOL_GRADES.map((grade) => ({ value: String(grade), label: gradeLabel(grade) })),
];
const FIELD_LABELS: Partial<Record<CellField, string>> = {
  rating_vocabulary: "Vocabulary",
  rating_homework: "Homework",
  rating_participation: "Participation",
  vocab_book: "Vocabulary 교재",
  wg_book: "Writing/Grammar 교재",
  rl_book: "Reading/Listening 교재",
  school_grade: "학년",
  grammar_class: "문법반",
};

function fieldLabel(field: CellField): string {
  const [kind, subject] = field.split(".") as [string, Subject | undefined];
  if (!subject) return FIELD_LABELS[field] ?? "";
  return `${SUBJECT_LABELS[subject]}${kind === "comment" ? " 코멘트" : ""}`;
}

export function ClassWorkspace({
  kind,
  classId,
  cards,
  subjects,
  averages,
  grammarClasses,
  canEdit,
  followsStudents,
  aiReady,
  links,
}: {
  kind: "regular" | "grammar";
  classId: string;
  cards: ReportCardRow[];
  subjects: Subject[];
  averages: AverageRow[];
  grammarClasses: { id: string; name: string }[];
  canEdit: boolean;
  /** 학년과 문법반을 학생관리에서 가져오는 성적표. 여기서는 고치지 않는다. */
  followsStudents: boolean;
  aiReady: boolean;
  links: { href: string; label: string }[];
}) {
  const router = useRouter();
  const cells = useCells(cards);
  const [tab, setTab] = useState<Tab>("scores");
  const target = useSave();
  const tabs: Tab[] =
    kind === "regular" ? ["scores", "comments", "details"] : ["scores", "comments"];

  function average(subject: Subject) {
    const shown = averages.filter(
      (row) =>
        row.subject === subject &&
        (subject === "grammar"
          ? kind === "grammar"
            ? row.class_id === classId
            : cards.some((card) => card.grammar_class_id === row.class_id)
          : row.class_id === classId),
    );
    // Grammar는 정규반이 아니라 문법반 평균이므로 반 이름을 함께 적는다.
    return shown.map((row) => (
      <span key={row.class_id} className="block">
        {subject === "grammar" && kind === "regular" && (
          <span className="font-normal">{row.class_name} </span>
        )}
        {row.average.toFixed(1)}
      </span>
    ));
  }

  const scoreColumns: GridColumn[] = [
    ...subjects.map((subject): GridColumn => ({
      field: `score.${subject}`,
      label: SUBJECT_LABELS[subject],
      className: "w-full min-w-15",
      footer: average(subject),
      readOnly: !canEdit,
    })),
    ...(kind === "regular"
      ? (["rating_vocabulary", "rating_homework", "rating_participation"] as const).map(
          (field): GridColumn => ({
            field,
            label: fieldLabel(field),
            className: "w-[9.3125rem]",
            options: RATING_OPTIONS,
            readOnly: !canEdit,
          }),
        )
      : []),
  ];
  const detailColumns: GridColumn[] = [
    {
      field: "school_grade",
      label: "학년",
      className: "w-22",
      options: GRADE_OPTIONS,
      readOnly: !canEdit || followsStudents,
    },
    {
      field: "grammar_class",
      label: "문법반",
      className: "w-28",
      readOnly: !canEdit || followsStudents,
      options: [
        { value: "", label: "–" },
        ...grammarClasses.map((item) => ({ value: item.id, label: item.name })),
      ],
    },
    ...(["vocab_book", "wg_book", "rl_book"] as const).map((field): GridColumn => ({
      field,
      label: fieldLabel(field),
      className: "w-44",
      list: bookListId(field),
      readOnly: !canEdit,
    })),
  ];

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-3 bg-background py-2 md:sticky md:top-0 md:z-20">
        <div role="group" aria-label="입력 화면" className="flex flex-wrap gap-2">
          {tabs.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={item === tab}
              onClick={() => setTab(item)}
              className={cn(
                "h-11 rounded-full border px-4 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:h-10",
                item === tab
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card text-secondary-foreground hover:border-gold",
              )}
            >
              {TABS[item]}
            </button>
          ))}
          {/* 문법반 화면에는 없다. 남은 입력을 저장한 뒤 옮겨 간다. */}
          {links.map((link) => (
            <button
              key={link.href}
              type="button"
              onClick={() => cells.saveThen(() => router.push(link.href))}
              className="h-11 rounded-full border bg-card px-4 text-sm text-secondary-foreground transition-colors hover:border-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:h-10"
            >
              {link.label}
            </button>
          ))}
        </div>
        {canEdit && (
          <div className="ml-auto flex items-center gap-2">
            <p
              role="status"
              className={cn(
                "rounded-md px-2.5 py-1.5 text-sm font-medium",
                cells.failure || cells.issues.length > 0
                  ? "bg-notice text-notice-foreground"
                  : "bg-success text-success-foreground",
              )}
            >
              {cells.failure
                ? "저장 실패"
                : cells.busy
                  ? "저장 중"
                  : cells.issues.length > 0
                    ? `저장하지 않은 칸 ${cells.issues.length}개`
                    : "모두 저장됨"}
            </p>
            {cells.failure && <Button onClick={cells.retry}>다시 저장</Button>}
          </div>
        )}
      </div>

      {cells.failure && (
        <p
          role="alert"
          className="mb-4 rounded-lg bg-notice px-3 py-2 text-sm text-notice-foreground"
        >
          {cells.failure}
        </p>
      )}
      <Issues issues={cells.issues} cards={cards} cells={cells} />
      <SaveMessage error={target.error} />

      {tab === "comments" ? (
        <CommentList
          cards={cards.filter((card) => card.is_target)}
          subjects={subjects}
          cells={cells}
          readOnly={!canEdit}
          aiReady={aiReady}
          showClass={kind === "grammar"}
        />
      ) : (
        <CellGrid
          key={tab}
          cards={cards}
          columns={tab === "scores" ? scoreColumns : detailColumns}
          cells={cells}
          extra={
            kind === "grammar"
              ? { label: "정규반", render: (card) => card.class_name_snapshot }
              : undefined
          }
          action={
            tab === "scores" && kind === "regular" && canEdit
              ? (card) => (
                  <Button
                    variant="outline"
                    aria-pressed={!card.is_target}
                    aria-label={`${card.student_name} 응시 안 함`}
                    disabled={target.pending || cells.busy}
                    onClick={() => target.save(() => setCardTarget(card.id, !card.is_target))}
                    className="px-2 text-foreground aria-pressed:border-notice-border aria-pressed:bg-notice aria-pressed:font-semibold"
                  >
                    응시 안 함
                  </Button>
                )
              : undefined
          }
        />
      )}
      {tab === "scores" && (
        <p className="mt-4 text-sm">
          {canEdit &&
            "점수는 0~100, 결시는 X로 적어 주세요. 엑셀에서 복사한 칸도 붙여넣을 수 있어요. "}
          보지 않은 과목은 비워 두세요. 빈칸은 평균과 성적표에서 빠집니다. 평균에 0점은 넣고 결시는
          뺍니다. Grammar는 문법반 평균입니다.
          {kind === "regular" &&
            canEdit &&
            " 시험을 보지 않은 학생은 [응시 안 함]을 누르면 평균, 시상, 성적표에서 빠지고, 다시 누르면 돌아옵니다."}
        </p>
      )}
      {tab === "details" && followsStudents && (
        <p className="mt-4 text-sm">
          학년과 문법반은 <TermLink href="/students">학생관리</TermLink>에서 고치면 여기와 성적표에
          바로 나옵니다.
        </p>
      )}
    </>
  );
}

function Issues({
  issues,
  cards,
  cells,
}: {
  issues: CellIssue[];
  cards: ReportCardRow[];
  cells: ReturnType<typeof useCells>;
}) {
  if (issues.length === 0) return null;
  const short = (text: string) => (text.length > 40 ? `${text.slice(0, 40)}…` : text || "빈칸");
  return (
    <ul
      role="alert"
      className="mb-4 flex flex-col gap-2 rounded-lg bg-notice px-3 py-2 text-sm text-notice-foreground"
    >
      {issues.map((issue) => (
        <li
          key={`${issue.cardId}|${issue.field}`}
          className="flex flex-wrap items-center gap-x-3 gap-y-1"
        >
          <span>
            <strong className="font-semibold">
              {cards.find((card) => card.id === issue.cardId)?.student_name}{" "}
              {fieldLabel(issue.field)}
            </strong>
            {issue.kind === "invalid"
              ? ` “${short(issue.text)}”은(는) 저장하지 않았습니다. 0~100 또는 X로 적어 주세요.`
              : ` 다른 곳에서 먼저 “${short(issue.current)}”(으)로 바뀌었습니다. 내 입력 “${short(issue.text)}”`}
          </span>
          {issue.kind === "conflict" && (
            <span className="flex gap-2">
              <Button variant="outline" onClick={() => cells.acceptTheirs(issue)}>
                바뀐 값 쓰기
              </Button>
              <Button variant="outline" onClick={() => cells.keepMine(issue)}>
                내 입력 저장
              </Button>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
