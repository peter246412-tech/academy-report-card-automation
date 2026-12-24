"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toResult, type ActionResult } from "@/lib/action-result";
import { getDb } from "@/lib/db";
import { removeFiles } from "@/lib/storage";
import { NAME_FIELDS, RANGE_KINDS, type NameFields } from "@/lib/textbooks/papers";
import { id, optionalText, uploadedFile } from "@/lib/validation";

const refresh = () => revalidatePath("/", "layout");

const RANGE_MESSAGE = "범위의 처음과 끝을 1부터 999까지의 숫자로 적어 주세요.";
const number = z
  .string()
  .trim()
  .regex(/^\d{1,3}$/, RANGE_MESSAGE)
  .transform(Number)
  .refine((value) => value > 0, RANGE_MESSAGE);

const paperSchema = z
  .object({
    rangeKind: z.enum(RANGE_KINDS),
    from: z.string(),
    /** 비우면 처음 번호 하나만이다. */
    to: z.string(),
    name: optionalText,
    nameFields: z.enum(Object.keys(NAME_FIELDS) as NameFields[]),
    shrink: z.boolean(),
  })
  .transform(({ rangeKind, from, to, ...paper }, context) => {
    if (rangeKind === "all")
      return { ...paper, range_kind: rangeKind, range_from: null, range_to: null };
    const first = number.safeParse(from);
    const last = number.safeParse(to.trim() || from);
    if (!first.success || !last.success) {
      context.addIssue({ code: "custom", message: RANGE_MESSAGE });
      return z.NEVER;
    }
    return { ...paper, range_kind: rangeKind, range_from: first.data, range_to: last.data };
  });
export type PaperInput = z.input<typeof paperSchema>;

const saveArgs = (paper: z.output<typeof paperSchema>) => ({
  p_range_kind: paper.range_kind,
  p_range_from: paper.range_from,
  p_range_to: paper.range_to,
  p_name: paper.name,
  p_name_fields: paper.nameFields,
  p_shrink: paper.shrink,
});

export async function createExamPaper(
  textbookId: string,
  input: PaperInput,
  uploaded: z.input<typeof uploadedFile>,
): Promise<ActionResult<string>> {
  return toResult("papers", async () => {
    const file = uploadedFile.parse(uploaded);
    try {
      const created = await (
        await getDb()
      ).call<string>("save_exam_paper", {
        p_id: null,
        p_textbook_id: id.parse(textbookId),
        ...saveArgs(paperSchema.parse(input)),
        p_file_path: file.path,
        p_file_name: file.name,
        p_expected_updated_at: null,
      });
      refresh();
      return created;
    } catch (error) {
      await removeFiles([file.path]);
      throw error;
    }
  });
}

export async function updateExamPaper(
  paperId: string,
  updatedAt: string,
  input: PaperInput,
): Promise<ActionResult> {
  return toResult("papers", async () => {
    await (
      await getDb()
    ).call("save_exam_paper", {
      p_id: id.parse(paperId),
      p_textbook_id: null,
      ...saveArgs(paperSchema.parse(input)),
      p_file_path: null,
      p_file_name: null,
      p_expected_updated_at: updatedAt,
    });
    refresh();
  });
}

/** 새로 생긴 시험지의 id를 돌려준다. */
export async function copyExamPaper(paperId: string): Promise<ActionResult<string>> {
  return toResult("papers", async () => {
    const copied = await (
      await getDb()
    ).call<string>("copy_exam_paper", { p_id: id.parse(paperId) });
    refresh();
    return copied;
  });
}

export async function deleteExamPaper(paperId: string): Promise<ActionResult> {
  return toResult("papers", async () => {
    const path = await (
      await getDb()
    ).call<string | null>("delete_exam_paper", { p_id: id.parse(paperId) });
    await removeFiles([path]);
    refresh();
  });
}
