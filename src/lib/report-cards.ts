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
  output_month: string;
  /** 이 반의 성적표를 지웠다. */
  is_removed: boolean;
  /** '응시 안 함'까지 센 수. */
  card_count: number;
  student_count: number;
  /** 점수나 결시를 하나라도 넣은 학생 수. */
  entered_count: number;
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
  /** false면 '응시 안 함'이다. 평균, 시상, 출력에서 빠진다. */
  is_target: boolean;
  award_choice: AwardChoice | null;
  updated_at: string;
  updated_by_name: string | null;
  /** "85", 결시 "X", 빈칸은 null 또는 없음. */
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
/** 결시는 "X". 보지 않은 과목은 scores에 없다. */
export type AwardScore = number | "X";
/** 순위에 넣지 않은 학생과 그 이유. */
export type AwardUnranked = Pick<AwardRank, "student_id" | "name" | "scores"> & {
  reason: "withdrawn" | "absent" | "blank" | "undecided" | "excluded";
  total: number | null;
  average: number | null;
};
export type AwardChoice = "include" | "exclude";
/** 다른 학생과 본 과목이 달라 순위에 넣을지 사람이 골라야 하는 학생. */
export type AwardQuestion = {
  card_id: string;
  name: string;
  choice: AwardChoice | null;
  /** 다른 학생은 봤는데 이 학생은 점수가 없는 과목. */
  lacks: Subject[];
  /** 이 학생만 점수가 있는 과목. */
  extra: Subject[];
};
export type AwardPreview = {
  questions: AwardQuestion[];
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

/** 점수, 결시, 코멘트, 평가를 하나도 넣지 않은 성적표. DB의 private.is_blank_card와 같다. */
export function isBlankCard(card: ReportCardRow): boolean {
  return (
    card.is_target &&
    !card.rating_vocabulary &&
    !card.rating_homework &&
    !card.rating_participation &&
    ![...Object.values(card.scores), ...Object.values(card.comments)].some(Boolean)
  );
}

const CYCLE: Record<string, { month: string; label: string }> = {
  "2 midterm": { month: "04", label: "1st Semester Midterm" },
  "2 final": { month: "06", label: "1st Semester Finalterm" },
  "4 midterm": { month: "10", label: "2nd Semester Midterm" },
  "4 final": { month: "12", label: "2nd Semester Finalterm" },
};

/** 새 성적표의 기본값. 학교 시험 주기에 없는 1·3분기는 분기 이름으로 제안한다. */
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
