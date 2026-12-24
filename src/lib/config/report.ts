/** 과목. 순서는 화면과 성적표에 나오는 순서다. */
export const SUBJECT_LABELS = {
  writing: "Writing(Alpha)",
  grammar: "Grammar",
  reading: "Reading",
  listening: "Listening·Speaking",
} as const;
export type Subject = keyof typeof SUBJECT_LABELS;
export const SUBJECTS = ["writing", "grammar", "reading", "listening"] as const;

export const RATINGS = ["Need Improvement", "Good", "Perfect"] as const;
export type Rating = (typeof RATINGS)[number];

export const EXAM_KINDS = ["midterm", "final"] as const;
export type ExamKind = (typeof EXAM_KINDS)[number];
export const EXAM_KIND_LABELS: Record<ExamKind, string> = {
  midterm: "중간고사",
  final: "기말고사",
};

export const AWARD_CRITERIA = ["total", "average", ...SUBJECTS] as const;
export type AwardCriteria = (typeof AWARD_CRITERIA)[number];
export const AWARD_LABELS: Record<AwardCriteria, string> = {
  total: "총점",
  average: "평균",
  ...SUBJECT_LABELS,
};
