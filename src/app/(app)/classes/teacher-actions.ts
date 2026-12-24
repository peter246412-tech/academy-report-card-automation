"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toResult, type ActionResult } from "@/lib/action-result";
import { TEACHER_ROLES } from "@/lib/config/staff";
import { getDb } from "@/lib/db";
import { cleanText, id, optionalEmail, optionalId, requiredText } from "@/lib/validation";

const teacherSchema = z.object({
  id: id.nullable(),
  name: requiredText("이름을 입력해 주세요."),
  email: optionalEmail,
  role: z.enum(TEACHER_ROLES),
  isActive: z.boolean(),
  updatedAt: z.string().nullable(),
});

export async function saveTeacher(input: z.input<typeof teacherSchema>): Promise<ActionResult> {
  return toResult("classes", async () => {
    const teacher = teacherSchema.parse(input);
    await (
      await getDb()
    ).call("save_teacher", {
      p_id: teacher.id,
      p_name: teacher.name,
      p_email: teacher.email,
      p_role: teacher.role,
      p_is_active: teacher.isActive,
      p_expected_updated_at: teacher.updatedAt,
    });
    revalidatePath("/", "layout");
  });
}

/** 한 줄에 하나씩 적은 선택지. 빈 줄과 중복은 뺀다. */
const choices = (message: string) =>
  z
    .string()
    .transform((value) => [...new Set(value.split("\n").map(cleanText).filter(Boolean))])
    .pipe(
      z
        .array(z.string().max(20, "선택지는 20자까지 적을 수 있습니다."))
        .min(1, message)
        .max(30, "선택지는 30개까지 적을 수 있습니다."),
    );

const optionsSchema = z.object({
  days: choices("요일을 하나 이상 적어 주세요."),
  timeSlots: choices("시간을 하나 이상 적어 주세요."),
  expectedDays: z.array(z.string()),
  expectedTimeSlots: z.array(z.string()),
});

export async function saveClassOptions(
  input: z.input<typeof optionsSchema>,
): Promise<ActionResult> {
  return toResult("classes", async () => {
    const options = optionsSchema.parse(input);
    await (
      await getDb()
    ).call("save_class_options", {
      p_days: options.days,
      p_time_slots: options.timeSlots,
      p_expected_days: options.expectedDays,
      p_expected_time_slots: options.expectedTimeSlots,
    });
    revalidatePath("/classes", "layout");
  });
}

const assignSchema = z.object({
  classId: id,
  teacherId: optionalId,
  expectedTeacherId: optionalId,
});

export async function setClassTeacher(input: z.input<typeof assignSchema>): Promise<ActionResult> {
  return toResult("classes", async () => {
    const change = assignSchema.parse(input);
    await (
      await getDb()
    ).call("set_class_teacher", {
      p_class_id: change.classId,
      p_teacher_id: change.teacherId,
      p_expected_teacher_id: change.expectedTeacherId,
    });
    revalidatePath("/", "layout");
  });
}
