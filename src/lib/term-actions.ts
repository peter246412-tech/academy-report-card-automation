"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toResult, type ActionResult } from "@/lib/action-result";
import { getDb } from "@/lib/db";
import { date, id, requiredText } from "@/lib/validation";

const termSchema = z
  .object({
    year: z
      .string()
      .regex(/^20[2-9]\d$/, "연도를 확인해 주세요.")
      .transform(Number),
    quarter: z.coerce.number().int().min(1).max(4),
    startDate: date,
    endDate: date,
  })
  .refine((term) => term.startDate < term.endDate, "종료일이 시작일보다 뒤여야 합니다.");

export type NewTerm = { year: string; quarter: string; startDate: string; endDate: string };

/** 열려 있던 분기는 DB에서 함께 잠근다. */
export async function openTerm(input: NewTerm): Promise<ActionResult> {
  return toResult("terms", async () => {
    const term = termSchema.parse(input);
    await (
      await getDb()
    ).call("open_term", {
      p_year: term.year,
      p_quarter: term.quarter,
      p_start_date: term.startDate,
      p_end_date: term.endDate,
    });
    revalidatePath("/", "layout");
  });
}

export async function lockTerm(termId: string): Promise<ActionResult> {
  return toResult("terms", async () => {
    await (await getDb()).call("lock_term", { p_id: id.parse(termId) });
    revalidatePath("/", "layout");
  });
}

export async function unlockTerm(termId: string, reason: string): Promise<ActionResult> {
  return toResult("terms", async () => {
    await (
      await getDb()
    ).call("unlock_term", {
      p_id: id.parse(termId),
      p_reason: requiredText("잠금을 푸는 이유를 적어 주세요.").parse(reason),
    });
    revalidatePath("/", "layout");
  });
}

/** 성적표나 시험지가 있는 분기는 DB가 막는다. */
export async function deleteTerm(termId: string): Promise<ActionResult> {
  return toResult("terms", async () => {
    await (await getDb()).call("delete_term", { p_id: id.parse(termId) });
    revalidatePath("/", "layout");
  });
}
