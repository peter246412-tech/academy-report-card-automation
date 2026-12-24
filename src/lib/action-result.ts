import { z } from "zod";
import { DbError } from "@/lib/db/types";

export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; message: string };

const DB_MESSAGES: Record<string, string> = {
  stale_data: "다른 곳에서 먼저 바뀌었습니다. 새로고침한 뒤 다시 저장해 주세요.",
  class_not_active: "폐강했거나 없는 반입니다. 반을 다시 골라 주세요.",
  class_has_students: "학생이 남아 있는 반은 폐강할 수 없습니다. 학생을 먼저 옮겨 주세요.",
  student_withdrawn: "퇴원한 학생입니다. 복귀 처리한 뒤 반을 배정해 주세요.",
  future_date: "오늘 이후 날짜는 고를 수 없습니다.",
  date_before_current: "지금 반에 배정된 날보다 앞선 날짜입니다.",
  date_overlaps_history: "그 날짜에는 이미 다른 반에 다닌 이력이 있습니다. 날짜를 확인해 주세요.",
  date_before_enrolled: "등록일보다 앞선 날짜입니다.",
  classes_active_name_key: "같은 이름의 반이 이미 있습니다.",
  teachers_active_name_key:
    "같은 이름의 선생님이 이미 있습니다. 구분할 수 있게 적어 주세요.",
  teachers_email_key: "다른 선생님이 이미 쓰고 있는 이메일입니다.",
  teacher_not_active: "목록에서 뺀 선생님입니다. 새로고침한 뒤 다시 골라 주세요.",
  teacher_has_classes: "담당하는 반이 남아 있습니다. 담당을 먼저 바꿔 주세요.",
  staff_allowlist_pkey: "이미 등록된 이메일입니다.",
  last_admin: "원장 계정은 하나 이상 있어야 합니다.",
  admin_only: "원장 계정만 할 수 있습니다.",
  term_not_newest: "이미 있거나 지난 분기입니다. 가장 최근 분기보다 뒤의 분기를 골라 주세요.",
  unlock_reason_required: "잠금을 푸는 이유를 적어 주세요.",
  term_locked: "잠긴 분기는 고칠 수 없습니다.",
  exams_one_kind_per_term: "이 분기에 같은 시험이 이미 있습니다.",
  student_in_other_class: "이 시험을 다른 반에서 본 학생입니다.",
  subject_not_assessed: "이 반에서 평가하지 않는 과목입니다.",
  award_missing_scores: "미입력 학생이 있어 확정할 수 없습니다. 점수나 X를 먼저 입력해 주세요.",
  award_no_candidates: "순위에 넣을 학생이 없습니다. 점수를 먼저 입력해 주세요.",
  students_legacy_id_key: "이미 등록된 학생ID입니다. 새로고침한 뒤 파일을 다시 골라 주세요.",
  "row-level security": "이 계정으로는 바꿀 수 없습니다.",
  classes_regular_needs_level: "정규반은 레벨을 골라야 합니다.",
};

/** 저장 작업을 실행하고, 실패하면 화면에 보여줄 문구로 바꾼다. */
export async function toResult<T>(work: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, message: error.issues[0].message };
    if (error instanceof DbError) {
      const code = Object.keys(DB_MESSAGES).find((key) => error.message.includes(key));
      if (code) return { ok: false, message: DB_MESSAGES[code] };
    }
    console.error(error);
    return { ok: false, message: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}
