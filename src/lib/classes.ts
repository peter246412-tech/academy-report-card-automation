import type { ClassKind } from "@/lib/config/school";
import type { StaffRole } from "@/lib/config/staff";
import type { Difficulty, QuestionCount, QuestionLanguage } from "@/lib/test-settings";

export type ClassRow = {
  id: string;
  kind: ClassKind;
  name: string;
  name_key: string;
  level_id: string | null;
  level_name: string | null;
  level_order: number | null;
  sort_no: number | null;
  days: string | null;
  time_slot: string | null;
  teacher_id: string | null;
  teacher_name: string | null;
  /** 담당이 없으면 null. */
  teacher_role: StaffRole | null;
  default_vocab_book: string | null;
  default_wg_book: string | null;
  default_rl_book: string | null;
  is_active: boolean;
  closed_at: string | null;
  updated_at: string;
  enrolled_count: number;
  paused_count: number;
  test_question_count: QuestionCount;
  test_written_count: number;
  test_difficulty: Difficulty;
  test_language: QuestionLanguage;
};

/** DB의 classes.name_key와 같은 규칙. 공백, 하이픈, 대소문자만 다른 이름은 같은 반이다. */
export function classNameKey(name: string): string {
  return name.replace(/[\s-]+/g, "").toLowerCase();
}

/** 예전 시트에서 이름이 바뀐 반. */
const RENAMED: Record<string, string> = { preinter4: "Inter2" };

/** 예전 반 이름이면 지금 이름으로 바꾼다. */
export const currentClassName = (name: string) => RENAMED[classNameKey(name)] ?? name;

/** 레벨 순서, 반 번호, 이름 순. 레벨이나 번호가 없는 반은 뒤에 둔다. */
export function compareClasses(a: ClassRow, b: ClassRow): number {
  return (
    (a.level_order ?? Infinity) - (b.level_order ?? Infinity) ||
    (a.sort_no ?? Infinity) - (b.sort_no ?? Infinity) ||
    a.name.localeCompare(b.name, "ko")
  );
}
