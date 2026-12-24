"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toResult, type ActionResult } from "@/lib/action-result";
import { getDb } from "@/lib/db";
import {
  DIFFICULTIES,
  QUESTION_COUNTS,
  QUESTION_LANGUAGES,
  type Difficulty,
  type QuestionLanguage,
} from "@/lib/test-settings";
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
  questionCount: z.coerce
    .number()
    .refine((value) => (QUESTION_COUNTS as readonly number[]).includes(value), "문항 수를 골라 주세요."),
  writtenCount: z.coerce
    .number("서술형 개수를 숫자로 적어 주세요.")
    .int("서술형 개수를 숫자로 적어 주세요.")
    .min(0, "서술형 개수를 숫자로 적어 주세요."),
  difficulty: z.enum(Object.keys(DIFFICULTIES) as Difficulty[]),
  language: z.enum(Object.keys(QUESTION_LANGUAGES) as QuestionLanguage[]),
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
      p_test_question_count: item.questionCount,
      p_test_written_count: item.writtenCount,
      p_test_difficulty: item.difficulty,
      p_test_language: item.language,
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
