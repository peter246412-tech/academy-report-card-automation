"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toResult, type ActionResult } from "@/lib/action-result";
import { getDb } from "@/lib/db";
import { id, optionalId, optionalText, requiredText } from "@/lib/validation";

const classSchema = z.object({
  id: id.nullable(),
  kind: z.enum(["regular", "grammar"]),
  name: requiredText("반 이름을 입력해 주세요."),
  levelId: optionalId,
  days: optionalText,
  timeSlot: optionalText,
  teacherId: optionalId,
  vocabBook: optionalText,
  wgBook: optionalText,
  rlBook: optionalText,
  updatedAt: z.string().nullable(),
});

export async function saveClass(input: z.input<typeof classSchema>): Promise<ActionResult<string>> {
  return toResult("classes", async () => {
    const item = classSchema.parse(input);
    const savedId = await (
      await getDb()
    ).call<string>("save_class", {
      p_id: item.id,
      p_kind: item.kind,
      p_name: item.name,
      p_level_id: item.levelId,
      p_days: item.days,
      p_time_slot: item.timeSlot,
      p_teacher_id: item.teacherId,
      p_vocab_book: item.vocabBook,
      p_wg_book: item.wgBook,
      p_rl_book: item.rlBook,
      p_expected_updated_at: item.updatedAt,
    });
    revalidatePath("/", "layout");
    return savedId;
  });
}

export async function setClassActive(classId: string, active: boolean): Promise<ActionResult> {
  return toResult("classes", async () => {
    await (
      await getDb()
    ).call("set_class_active", {
      p_id: id.parse(classId),
      p_active: z.boolean().parse(active),
    });
    revalidatePath("/", "layout");
  });
}

export async function deleteClass(classId: string): Promise<ActionResult> {
  return toResult("classes", async () => {
    await (await getDb()).call("delete_class", { p_id: id.parse(classId) });
    revalidatePath("/", "layout");
  });
}
