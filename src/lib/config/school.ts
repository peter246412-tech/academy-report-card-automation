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

/** 학생관리 목록에서 칸마다 저장하는 항목. DB의 save_student_cell이 받는 이름과 같다. */
export const STUDENT_FIELD_LABELS = {
  name: "이름",
  school_grade: "학년",
  phone: "학생 번호",
  mother_phone: "엄마 번호",
  father_phone: "아빠 번호",
  parent_code: "학부모 코드",
  care_pickup: "돌봄",
  care_school: "학교 이름",
  care_phone: "돌봄교실 전화번호",
  care_extension: "내선 (반 번호)",
} as const;
export type StudentField = keyof typeof STUDENT_FIELD_LABELS;
