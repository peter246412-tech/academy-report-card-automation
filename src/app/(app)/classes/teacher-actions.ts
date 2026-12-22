"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toResult, type ActionResult } from "@/lib/action-result";
import { getDb } from "@/lib/db";
import { id, optionalEmail, optionalId, requiredText } from "@/lib/validation";

const teacherSchema = z.object({
  id: id.nullable(),
  name: requiredText("선생님 이름을 입력해 주세요."),
  email: optionalEmail,
  isActive: z.boolean(),
  updatedAt: z.string().nullable(),
});

export async function saveTeacher(input: z.input<typeof teacherSchema>): Promise<ActionResult> {
  return toResult(async () => {
    const teacher = teacherSchema.parse(input);
    await (await getDb()).call("save_teacher", {
      p_id: teacher.id,
      p_name: teacher.name,
      p_email: teacher.email,
      p_is_active: teacher.isActive,
      p_expected_updated_at: teacher.updatedAt,
    });
    revalidatePath("/", "layout");
  });
}

const assignSchema = z.object({
  classId: id,
  teacherId: optionalId,
  expectedTeacherId: optionalId,
});

export async function setClassTeacher(input: z.input<typeof assignSchema>): Promise<ActionResult> {
  return toResult(async () => {
    const change = assignSchema.parse(input);
    await (await getDb()).call("set_class_teacher", {
      p_class_id: change.classId,
      p_teacher_id: change.teacherId,
      p_expected_teacher_id: change.expectedTeacherId,
    });
    revalidatePath("/", "layout");
  });
}
