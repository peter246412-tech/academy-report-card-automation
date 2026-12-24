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
  grammar: "문법반",
} as const;
export type ClassKind = keyof typeof CLASS_KIND_LABELS;
export const CLASS_KINDS = ["regular", "grammar"] as const satisfies readonly ClassKind[];

export const GUARDIAN_RELATIONS = { mother: "엄마", father: "아빠", other: "기타" } as const;
export type GuardianRelation = keyof typeof GUARDIAN_RELATIONS;
export const MAX_GUARDIANS = 10;
