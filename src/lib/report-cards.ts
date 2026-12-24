import type { ExamKind, Subject } from "@/lib/config/report";
import type { StudentStatus } from "@/lib/config/school";
import type { Term } from "@/lib/terms";

export type ExamRow = {
  id: string;
  term_id: string;
  kind: ExamKind;
  report_title: string;
  comment_section_title: string;
  output_month: string;
  updated_at: string;
};

export type ExamClassRow = {
  id: string;
  exam_id: string;
  class_id: string;
  class_name_snapshot: string;
  subjects: Subject[];
  output_month: string;
  student_count: number;
  missing_count: number;
  award_count: number;
};

export type ReportCardRow = {
  id: string;
  exam_id: string;
  student_id: string;
  student_name: string;
  student_status: StudentStatus;
  class_id: string;
  class_name_snapshot: string;
  school_grade_snapshot: number | null;
  grammar_class_id: string | null;
  grammar_class_name_snapshot: string | null;
  vocab_book: string | null;
  wg_book: string | null;
  rl_book: string | null;
  rating_vocabulary: string | null;
  rating_homework: string | null;
  rating_participation: string | null;
  is_target: boolean;
  updated_at: string;
  updated_by_name: string | null;
  /** "85", 결시 "X", 미입력 null 또는 없음. */
  scores: Partial<Record<Subject, string | null>>;
  comments: Partial<Record<Subject, string | null>>;
  originals: Partial<Record<Subject, string | null>>;
};

export type AverageRow = {
  id: string;
  exam_id: string;
  subject: Subject;
  class_id: string;
  class_name: string;
  average: number;
  score_count: number;
};

export type AwardRank = {
  student_id: string;
  name: string;
  rank: number;
  total: number;
  average: number;
  scores: Partial<Record<Subject, AwardScore>>;
};
/** 결시 "X", 해당 없음 "na", 미입력 null. */
export type AwardScore = number | "X" | "na" | null;
/** 순위에 넣지 않은 학생과 그 이유. */
export type AwardUnranked = Pick<AwardRank, "student_id" | "name" | "scores"> & {
  reason: "withdrawn" | "missing" | "absent" | "na";
  total: number | null;
  average: number | null;
};
export type AwardPreview = {
  missing: string[];
  ranking: AwardRank[];
  unranked: AwardUnranked[];
};

/** 표의 칸 이름. DB의 save_report_cells가 받는 이름과 같다. */
export type CellField =
  | `score.${Subject}`
  | `comment.${Subject}`
  | "rating_vocabulary"
  | "rating_homework"
  | "rating_participation"
  | "vocab_book"
  | "wg_book"
  | "rl_book"
  | "school_grade"
  | "grammar_class";

/** 칸의 저장된 값. 빈칸은 ""이다. */
export function cellValue(card: ReportCardRow, field: CellField): string {
  if (field === "school_grade") return String(card.school_grade_snapshot ?? "");
  if (field === "grammar_class") return card.grammar_class_id ?? "";
  const [kind, subject] = field.split(".") as [string, Subject | undefined];
  if (subject) return (kind === "score" ? card.scores : card.comments)[subject] ?? "";
  return (card[field as keyof ReportCardRow] as string | null) ?? "";
}

/**
 * 입력한 점수를 저장할 형태로 바꾼다. 빈칸은 null, 결시는 "X", 점수는 "85"나 "85.5".
 * 저장할 수 없는 값이면 undefined.
 */
export function parseScore(input: string): string | null | undefined {
  // 한글 입력 상태에서 X 키를 누르면 ㅌ, 전각 문자는 반각으로 본다.
  const text = input.normalize("NFKC").trim();
  if (!text) return null;
  if (/^[xㅌᄐ]$/i.test(text)) return "X";
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return undefined;
  const score = Number(text);
  return score <= 100 ? String(score) : undefined;
}

/** 문법반이 없는 학생의 Grammar는 '해당 없음'이다. 0점, 결시, 미입력과 다르다. */
export function isNotApplicable(
  card: Pick<ReportCardRow, "grammar_class_id">,
  subject: Subject,
): boolean {
  return subject === "grammar" && card.grammar_class_id === null;
}

export function missingSubjects(card: ReportCardRow, subjects: readonly Subject[]): Subject[] {
  return subjects.filter(
    (subject) => !card.scores[subject] && !isNotApplicable(card, subject),
  );
}

const CYCLE: Record<string, { month: string; label: string }> = {
  "2 midterm": { month: "04", label: "1st Semester Midterm" },
  "2 final": { month: "06", label: "1st Semester Finalterm" },
  "4 midterm": { month: "10", label: "2nd Semester Midterm" },
  "4 final": { month: "12", label: "2nd Semester Finalterm" },
};

/** 새 시험의 기본값. 학교 시험 주기에 없는 1·3분기는 분기 이름으로 제안한다. */
export function examDefaults(term: Pick<Term, "year" | "quarter">, kind: ExamKind) {
  const { month, label } = CYCLE[`${term.quarter} ${kind}`] ?? {
    month: String(term.quarter * 3 - (kind === "midterm" ? 2 : 0)).padStart(2, "0"),
    label: `${term.quarter === 1 ? "1st" : "3rd"} Quarter ${kind === "midterm" ? "Midterm" : "Finalterm"}`,
  };
  return {
    outputMonth: `${term.year}-${month}`,
    reportTitle: `English Achievement Report – ${label} ${term.year}`,
  };
}

/** 이 반이 직전 시험에서 평가한 과목. 없으면 null. */
export function previousSubjects(
  rows: readonly ExamClassRow[],
  classId: string,
  exam: Pick<ExamRow, "id" | "output_month">,
): Subject[] | null {
  const earlier = rows
    .filter(
      (row) =>
        row.class_id === classId &&
        row.exam_id !== exam.id &&
        row.output_month <= exam.output_month,
    )
    .sort((a, b) => b.output_month.localeCompare(a.output_month));
  return earlier[0]?.subjects ?? null;
}
