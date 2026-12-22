export const SCHOOL_GRADES = [1, 2, 3, 4, 5, 6] as const;

export function gradeLabel(grade: number | null): string {
  return grade ? `${grade}학년` : "";
}

export const STUDENT_STATUS_LABELS = {
  enrolled: "재원",
  paused: "휴원",
  withdrawn: "퇴원",
} as const;
export type StudentStatus = keyof typeof STUDENT_STATUS_LABELS;

export const CLASS_KIND_LABELS = {
  regular: "정규반",
  grammar: "Grammar반",
} as const;
export type ClassKind = keyof typeof CLASS_KIND_LABELS;
export const CLASS_KINDS = ["regular", "grammar"] as const satisfies readonly ClassKind[];
