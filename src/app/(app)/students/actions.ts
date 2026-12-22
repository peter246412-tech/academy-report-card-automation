"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toResult, type ActionResult } from "@/lib/action-result";
import { getDb } from "@/lib/db";
import { date, id, optionalGrade, optionalId, requiredText } from "@/lib/validation";

const kind = z.enum(["regular", "grammar"]);
const status = z.enum(["enrolled", "paused", "withdrawn"]);

const registerSchema = z.object({
  name: requiredText("학생 이름을 입력해 주세요."),
  schoolGrade: optionalGrade,
  enrolledAt: date,
  regularClassId: optionalId,
  grammarClassId: optionalId,
});

export async function registerStudent(
  input: z.input<typeof registerSchema>,
): Promise<ActionResult<string>> {
  return toResult(async () => {
    const student = registerSchema.parse(input);
    const newId = await (await getDb()).call<string>("register_student", {
      p_name: student.name,
      p_school_grade: student.schoolGrade,
      p_enrolled_at: student.enrolledAt,
      p_regular_class_id: student.regularClassId,
      p_grammar_class_id: student.grammarClassId,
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
  return toResult(async () => {
    const { rows, enrolledAt } = rosterSchema.parse(input);
    const count = await (await getDb()).call<number>("register_students", {
      p_rows: rows.map((row) => ({ name: row.name, class_id: row.classId })),
      p_enrolled_at: enrolledAt,
    });
    revalidatePath("/", "layout");
    return count;
  });
}

const saveSchema = z.object({
  id,
  name: requiredText("학생 이름을 입력해 주세요."),
  schoolGrade: optionalGrade,
  enrolledAt: date,
  updatedAt: z.string(),
});

export async function saveStudent(input: z.input<typeof saveSchema>): Promise<ActionResult> {
  return toResult(async () => {
    const student = saveSchema.parse(input);
    await (await getDb()).call("save_student", {
      p_id: student.id,
      p_name: student.name,
      p_school_grade: student.schoolGrade,
      p_enrolled_at: student.enrolledAt,
      p_expected_updated_at: student.updatedAt,
    });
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
  return toResult(async () => {
    const change = assignSchema.parse(input);
    await (await getDb()).call("assign_class", {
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
  return toResult(async () => {
    const change = statusSchema.parse(input);
    await (await getDb()).call("set_student_status", {
      p_student_id: change.studentId,
      p_status: change.status,
      p_expected_status: change.expectedStatus,
      p_date: change.date,
    });
    revalidatePath("/", "layout");
  });
}
