"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toResult, type ActionResult } from "@/lib/action-result";
import type { StudentField } from "@/lib/config/school";
import { getDb } from "@/lib/db";
import {
  date,
  id,
  optionalGrade,
  optionalId,
  optionalPhone,
  optionalText,
  requiredText,
} from "@/lib/validation";

const kind = z.enum(["regular", "grammar"]);
const status = z.enum(["enrolled", "paused", "withdrawn"]);

const phoneMessage = (label: string) => `${label}를 확인해 주세요. 예: 010-1234-5678`;
const CELLS = {
  name: requiredText("학생 이름을 입력해 주세요."),
  school_grade: z.union([z.literal(""), z.enum(["1", "2", "3", "4", "5", "6"])]),
  phone: optionalPhone(phoneMessage("학생 번호")),
  mother_phone: optionalPhone(phoneMessage("엄마 번호")),
  father_phone: optionalPhone(phoneMessage("아빠 번호")),
  parent_code: z
    .string()
    .trim()
    .regex(/^(\d{4})?$/, "학부모 코드는 숫자 4자리로 적어 주세요."),
  care_pickup: z.enum(["true", "false"]),
  care_school: optionalText,
  care_phone: optionalPhone("돌봄교실 전화번호를 확인해 주세요. 예: 02-123-4567"),
  care_extension: optionalText.pipe(
    z.string().max(20, "내선(반 번호)은 20자까지 적을 수 있습니다.").nullable(),
  ),
} satisfies Record<StudentField, z.ZodType<string | null>>;
const field = z.enum(Object.keys(CELLS) as [StudentField, ...StudentField[]]);

const registerSchema = z.object({
  name: CELLS.name,
  schoolGrade: optionalGrade,
  enrolledAt: date,
  regularClassId: optionalId,
  grammarClassId: optionalId,
  details: z.object(CELLS).omit({ name: true, school_grade: true }),
});

export async function registerStudent(
  input: z.input<typeof registerSchema>,
): Promise<ActionResult<string>> {
  return toResult("students", async () => {
    const student = registerSchema.parse(input);
    const newId = await (
      await getDb()
    ).call<string>("register_new_student", {
      p_name: student.name,
      p_school_grade: student.schoolGrade,
      p_enrolled_at: student.enrolledAt,
      p_regular_class_id: student.regularClassId,
      p_grammar_class_id: student.grammarClassId,
      p_details: Object.fromEntries(
        Object.entries(student.details).map(([key, value]) => [key, value || null]),
      ),
    });
    revalidatePath("/", "layout");
    return newId;
  });
}

const rosterSchema = z.object({
  enrolledAt: date,
  rows: z
    .array(z.object({ name: requiredText("이름이 없는 학생이 있습니다."), classId: id }))
    .min(1, "등록할 학생을 골라 주세요.")
    .max(500, "한 번에 500명까지 등록할 수 있습니다."),
});

export async function registerRoster(
  input: z.input<typeof rosterSchema>,
): Promise<ActionResult<number>> {
  return toResult("students", async () => {
    const { rows, enrolledAt } = rosterSchema.parse(input);
    const count = await (
      await getDb()
    ).call<number>("register_students", {
      p_rows: rows.map((row) => ({ name: row.name, class_id: row.classId })),
      p_enrolled_at: enrolledAt,
    });
    revalidatePath("/", "layout");
    return count;
  });
}

/** 목록의 칸 하나를 저장한다. expected는 화면에서 본 값이다. */
export async function saveStudentCell(input: {
  id: string;
  field: StudentField;
  value: string;
  expected: string;
}): Promise<ActionResult> {
  return toResult("students", async () => {
    const name = field.parse(input.field);
    await (
      await getDb()
    ).call("save_student_cell", {
      p_id: id.parse(input.id),
      p_field: name,
      p_value: CELLS[name].parse(input.value) || null,
      p_expected: z.string().parse(input.expected) || null,
    });
    revalidatePath("/", "layout");
  });
}

const ids = z.array(id).min(1, "학생을 먼저 골라 주세요.").max(500);

export async function moveStudents(
  studentIds: string[],
  classId: string,
): Promise<ActionResult<number>> {
  return toResult("students", async () => {
    const moved = await (
      await getDb()
    ).call<number>("move_students", { p_ids: ids.parse(studentIds), p_class_id: id.parse(classId) });
    revalidatePath("/", "layout");
    return moved;
  });
}

const undoSchema = z.array(
  z.object({
    id,
    status,
    paused_at: z.iso.date().nullable(),
    enrollments: z.array(id),
  }),
);
/** 퇴원하기 전의 상태와 반. */
export type WithdrawUndo = z.infer<typeof undoSchema>;

export async function withdrawStudents(studentIds: string[]): Promise<ActionResult<WithdrawUndo>> {
  return toResult("students", async () => {
    const undo = await (
      await getDb()
    ).call<WithdrawUndo>("withdraw_students", { p_ids: ids.parse(studentIds) });
    revalidatePath("/", "layout");
    return undo;
  });
}

export async function undoWithdraw(undo: WithdrawUndo): Promise<ActionResult> {
  return toResult("students", async () => {
    await (await getDb()).call("undo_withdraw", { p_undo: undoSchema.parse(undo) });
    revalidatePath("/", "layout");
  });
}

const assignSchema = z.object({
  studentId: id,
  kind,
  classId: optionalId,
  expectedClassId: optionalId,
  date,
});

export async function assignClass(input: z.input<typeof assignSchema>): Promise<ActionResult> {
  return toResult("students", async () => {
    const change = assignSchema.parse(input);
    await (
      await getDb()
    ).call("assign_class", {
      p_student_id: change.studentId,
      p_kind: change.kind,
      p_class_id: change.classId,
      p_expected_class_id: change.expectedClassId,
      p_date: change.date,
    });
    revalidatePath("/", "layout");
  });
}

const statusSchema = z.object({ studentId: id, status, expectedStatus: status, date });

export async function setStudentStatus(input: z.input<typeof statusSchema>): Promise<ActionResult> {
  return toResult("students", async () => {
    const change = statusSchema.parse(input);
    await (
      await getDb()
    ).call("set_student_status", {
      p_student_id: change.studentId,
      p_status: change.status,
      p_expected_status: change.expectedStatus,
      p_date: change.date,
    });
    revalidatePath("/", "layout");
  });
}

export async function deleteStudent(studentId: string): Promise<ActionResult> {
  return toResult("students", async () => {
    await (await getDb()).call("delete_student", { p_id: id.parse(studentId) });
    revalidatePath("/", "layout");
  });
}
