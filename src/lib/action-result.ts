import { z } from "zod";
import { PermissionError, requirePermission } from "@/lib/auth/viewer";
import type { Permission } from "@/lib/config/staff";
import { DbError } from "@/lib/db/types";

export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; message: string };

const DB_MESSAGES: Record<string, string> = {
  stale_data: "다른 곳에서 먼저 바뀌었습니다. 새로고침한 뒤 다시 저장해 주세요.",
  class_not_active: "폐강했거나 없는 반입니다. 새로고침한 뒤 반을 다시 골라 주세요.",
  class_has_students:
    "학생이 남아 있는 반은 폐강하거나 삭제할 수 없습니다. 학생을 먼저 옮겨 주세요.",
  student_withdrawn: "퇴원한 학생입니다. 학생관리에서 상태를 재원으로 바꾼 뒤 반을 골라 주세요.",
  future_date: "오늘 이후 날짜는 고를 수 없습니다. 오늘이나 지난 날짜를 골라 주세요.",
  date_before_current: "지금 반에 배정된 날보다 앞선 날짜입니다. 그 뒤의 날짜를 골라 주세요.",
  date_overlaps_history: "그 날짜에는 이미 다른 반에 다닌 이력이 있습니다. 날짜를 확인해 주세요.",
  date_before_enrolled: "등록일보다 앞선 날짜입니다. 등록일 뒤의 날짜를 골라 주세요.",
  classes_active_name_key: "같은 이름의 반이 이미 있습니다. 다른 이름을 적어 주세요.",
  teachers_active_name_key: "담당 목록에 같은 이름이 이미 있습니다. 구분할 수 있게 적어 주세요.",
  teachers_email_key: "담당 목록에 이미 있는 이메일입니다. 목록에서 확인해 주세요.",
  teacher_not_active: "담당 목록에서 뺀 사람입니다. 새로고침한 뒤 다시 골라 주세요.",
  teacher_has_classes: "담당하는 반이 남아 있습니다. 담당을 먼저 바꿔 주세요.",
  staff_allowlist_pkey: "이미 등록된 이메일입니다. 직원 목록에서 확인해 주세요.",
  last_admin: "원장 계정은 하나 이상 있어야 합니다. 다른 직원을 먼저 원장으로 바꿔 주세요.",
  admin_only: "원장 계정만 할 수 있는 일입니다. 원장님께 요청해 주세요.",
  term_not_newest: "이미 있거나 지난 분기입니다. 가장 최근 분기보다 뒤의 분기를 골라 주세요.",
  unlock_reason_required: "잠금을 푸는 이유를 적어 주세요.",
  term_locked: "잠긴 분기는 고칠 수 없습니다. 고치려면 원장님께 잠금 풀기를 요청해 주세요.",
  exams_one_kind_per_term: "이 분기에 같은 성적표가 이미 있습니다. 새로고침한 뒤 확인해 주세요.",
  student_in_other_class:
    "다른 반의 성적표에 들어 있는 학생입니다. 그 반의 성적 입력에서 확인해 주세요.",
  award_undecided:
    "본 과목이 다른 학생이 있습니다. 순위표 위에서 [제외] 또는 [포함]을 먼저 골라 주세요.",
  award_no_candidates: "순위에 넣을 학생이 없습니다. 점수를 먼저 입력해 주세요.",
  students_legacy_id_key: "이미 등록된 학생ID입니다. 새로고침한 뒤 파일을 다시 골라 주세요.",
  student_contacts_phone: "학생 전화번호를 확인해 주세요. 예: 010-1234-5678",
  student_guardians_phone: "보호자 전화번호를 확인해 주세요. 예: 010-1234-5678",
  student_contacts_parent_code: "학부모 코드는 숫자 4자리로 적어 주세요.",
  student_contacts_care_phone: "돌봄교실 전화번호를 확인해 주세요. 예: 02-123-4567",
  writing_tests_title: "이 분기에 같은 이름의 시험지가 이미 있습니다. 시험명을 다르게 적어 주세요.",
  writing_test_students_once:
    "이 시험지에 이미 있는 학생이 들어 있습니다. 새로고침한 뒤 다시 확인해 주세요.",
  writing_questions_invalid:
    "학생마다 서로 다른 25문항이어야 하는데 맞지 않아 저장하지 않았습니다. 문장 은행을 확인한 뒤 다시 출제해 주세요.",
  textbooks_name: "이 영역에 같은 이름의 교재가 이미 있습니다. 교재관리 목록에서 확인해 주세요.",
  textbook_has_body:
    "본문이나 시험지가 있는 교재는 Reading이나 Grammar로만 옮길 수 있습니다. 다른 영역으로 쓰려면 그 영역에 새로 추가해 주세요.",
  exam_papers_range: "범위를 확인해 주세요. 끝 번호는 처음 번호와 같거나 커야 합니다.",
  student_in_locked_term:
    "잠긴 분기에 기록이 있는 학생은 삭제할 수 없습니다. 학생관리에서 상태를 퇴원으로 바꿔 주세요. 꼭 지워야 하면 원장님이 잠금을 먼저 풀어야 합니다.",
  student_records_admin_only:
    "기록이 있는 학생은 원장님만 삭제할 수 있습니다. 학생관리에서 상태를 퇴원으로 바꿔 주세요.",
  class_in_locked_term: "잠긴 분기에 기록이 있는 반은 삭제할 수 없습니다. [폐강하기]를 해 주세요.",
  class_records_admin_only: "성적이 있는 반은 원장님만 삭제할 수 있습니다. [폐강하기]를 해 주세요.",
  term_has_records: "이 분기에 성적표나 시험지가 있습니다. 먼저 삭제한 뒤 분기를 지워 주세요.",
  role_not_allowed:
    "이 계정으로는 할 수 없는 일입니다. 필요하면 원장님께 역할 변경을 요청해 주세요.",
  "row-level security":
    "이 계정으로는 할 수 없는 일입니다. 필요하면 원장님께 역할 변경을 요청해 주세요.",
  classes_test_written_count: "서술형 개수는 문항 수보다 많을 수 없습니다.",
  classes_regular_needs_level: "정규반은 레벨을 골라야 합니다.",
};

/** 역할을 확인한 뒤 저장 작업을 실행하고, 실패하면 화면에 보여줄 문구로 바꾼다. */
export async function toResult<T>(
  permission: Permission,
  work: () => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    await requirePermission(permission);
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, message: error.issues[0].message };
    if (error instanceof PermissionError) return { ok: false, message: error.message };
    if (error instanceof DbError) {
      const code = Object.keys(DB_MESSAGES).find((key) => error.message.includes(key));
      if (code) return { ok: false, message: DB_MESSAGES[code] };
    }
    console.error(error);
    return { ok: false, message: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}
