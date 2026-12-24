import type { ReportItem } from "@/lib/config/output";
import { SUBJECT_LABELS, type Subject } from "@/lib/config/report";
import { gradeLabel } from "@/lib/config/school";
import { missingSubjects, type AverageRow, type ReportCardRow } from "@/lib/report-cards";

export type LabeledValue = { label: string; value: string };
/** 성적표 한 장에 인쇄할 내용. 비어 있는 항목과 설정에서 끈 항목은 이미 빠져 있다. */
export type Report = {
  cardId: string;
  studentName: string;
  grade: string;
  className: string;
  attitude: LabeledValue[];
  chart: { label: string; score: number; average: number | null }[];
  textbooks: LabeledValue[];
  comments: LabeledValue[];
};

const RATING_FIELDS = [
  ["Vocabulary", "rating_vocabulary"],
  ["Homework", "rating_homework"],
  ["Participation", "rating_participation"],
] as const;
const BOOK_FIELDS = [
  ["Vocabulary", "vocab_book"],
  ["Writing/Grammar", "wg_book"],
  ["Reading/Listening", "rl_book"],
] as const;

/** 인쇄할 점수. 결시와 미입력은 null이고 0점은 0이다. */
function printedScore(card: ReportCardRow, subject: Subject): number | null {
  const score = card.scores[subject];
  return !score || score === "X" ? null : Number(score);
}

const scoredSubjects = (card: ReportCardRow, subjects: readonly Subject[]) =>
  subjects.filter((subject) => printedScore(card, subject) !== null);

function filled(
  card: ReportCardRow,
  fields: readonly (readonly [string, keyof ReportCardRow])[],
): LabeledValue[] {
  return fields.flatMap(([label, field]) => {
    const value = String(card[field] ?? "").trim();
    return value ? [{ label, value }] : [];
  });
}

export function buildReport(
  card: ReportCardRow,
  subjects: readonly Subject[],
  averages: readonly AverageRow[],
  show: readonly ReportItem[],
): Report {
  const scored = scoredSubjects(card, subjects);
  const average = (subject: Subject) => {
    const classId = subject === "grammar" ? card.grammar_class_id : card.class_id;
    return (
      averages.find((row) => row.subject === subject && row.class_id === classId)?.average ?? null
    );
  };
  return {
    cardId: card.id,
    studentName: card.student_name,
    grade: gradeLabel(card.school_grade_snapshot),
    className: card.class_name_snapshot,
    attitude: show.includes("attitude") ? filled(card, RATING_FIELDS) : [],
    chart: show.includes("chart")
      ? scored.map((subject) => ({
          label: SUBJECT_LABELS[subject],
          score: printedScore(card, subject)!,
          average: show.includes("average") ? average(subject) : null,
        }))
      : [],
    textbooks: show.includes("textbooks") ? filled(card, BOOK_FIELDS) : [],
    comments: show.includes("comments")
      ? scored.flatMap((subject) => {
          const value = card.comments[subject]?.trim();
          return value ? [{ label: SUBJECT_LABELS[subject], value }] : [];
        })
      : [],
  };
}

/** 점수가 하나도 없으면 성적표를 만들 수 없다. 나머지 빠진 항목은 알리기만 한다. */
export function canPrint(card: ReportCardRow, subjects: readonly Subject[]): boolean {
  return scoredSubjects(card, subjects).length > 0;
}

const CHECKS = {
  empty: "점수가 하나도 없어 인쇄에서 빠지는 학생",
  missing: "점수 미입력",
  comments: "코멘트가 빈 학생",
  ratings: "평가가 빈 학생",
  grade: "학년이 빈 학생",
  withdrawn: "퇴원한 학생",
} as const;
export type PrintCheck = { key: keyof typeof CHECKS; label: string; students: string[] };

/** 인쇄 전 점검. 해당하는 학생이 있는 항목만 돌려준다. */
export function printChecks(
  cards: readonly ReportCardRow[],
  subjects: readonly Subject[],
  show: readonly ReportItem[],
): PrintCheck[] {
  const found = Object.fromEntries(
    Object.keys(CHECKS).map((key) => [key, [] as string[]]),
  ) as Record<PrintCheck["key"], string[]>;
  for (const card of cards) {
    const name = card.student_name;
    if (!canPrint(card, subjects)) {
      found.empty.push(name);
      continue;
    }
    const add = (key: PrintCheck["key"], labels: readonly string[]) => {
      if (labels.length > 0) found[key].push(`${name}(${labels.join(", ")})`);
    };
    const labels = (items: readonly Subject[]) => items.map((subject) => SUBJECT_LABELS[subject]);
    add("missing", labels(missingSubjects(card, subjects)));
    if (show.includes("comments")) {
      const blank = scoredSubjects(card, subjects).filter((item) => !card.comments[item]?.trim());
      add("comments", labels(blank));
    }
    if (show.includes("attitude")) {
      add(
        "ratings",
        RATING_FIELDS.filter(([, field]) => !card[field]).map(([label]) => label),
      );
    }
    if (card.school_grade_snapshot === null) found.grade.push(name);
    if (card.student_status === "withdrawn") found.withdrawn.push(name);
  }
  return (Object.keys(CHECKS) as PrintCheck["key"][])
    .filter((key) => found[key].length > 0)
    .map((key) => ({ key, label: CHECKS[key], students: found[key] }));
}

/** 브라우저가 PDF 파일 이름으로 쓰는 문서 제목. 학생 이름이 없으면 반 전체다. */
export function reportFileName(outputMonth: string, className: string, studentName?: string) {
  const [year, month] = outputMonth.split("-");
  return [`${year}년 ${Number(month)}월`, className, studentName, "영어성적표"]
    .filter(Boolean)
    .join("_")
    .replace(/[\\/:*?"<>|]/g, "-");
}
