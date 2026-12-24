"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toResult, type ActionResult } from "@/lib/action-result";
import { getPolishProvider } from "@/lib/ai";
import { polishComments, PolishError } from "@/lib/ai/polish";
import { AWARD_CRITERIA, EXAM_KINDS, RATINGS, SUBJECTS, type Subject } from "@/lib/config/report";
import { getExam, listReportCards } from "@/lib/data/reports";
import { listStudents } from "@/lib/data/school";
import { listTerms } from "@/lib/data/terms";
import { getDb } from "@/lib/db";
import { parseScore, type AwardChoice, type AwardRank, type CellField } from "@/lib/report-cards";
import { date, id, optionalText, requiredText } from "@/lib/validation";

const subject = z.enum(SUBJECTS);
const subjects = z.array(subject).min(1);
const comment = z.string().max(5000, "코멘트는 5000자까지 적을 수 있습니다.");

const examSchema = z.object({
  id: id.nullable(),
  termId: id,
  kind: z.enum(EXAM_KINDS),
  reportTitle: requiredText("성적표 제목을 입력해 주세요."),
  commentSectionTitle: optionalText,
  outputMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "출력월을 확인해 주세요."),
  updatedAt: z.string().nullable(),
});

export async function saveExam(input: z.input<typeof examSchema>): Promise<ActionResult<string>> {
  return toResult("grades", async () => {
    const exam = examSchema.parse(input);
    const saved = await (
      await getDb()
    ).call<string>("save_exam", {
      p_id: exam.id,
      p_term_id: exam.termId,
      p_kind: exam.kind,
      p_report_title: exam.reportTitle,
      p_comment_section_title: exam.commentSectionTitle ?? "",
      p_output_month: `${exam.outputMonth}-01`,
      p_expected_updated_at: exam.updatedAt,
    });
    revalidatePath("/report-cards", "layout");
    return saved;
  });
}

/** 중간·기말 성적표를 통째로 지운다. */
export async function deleteExam(examId: string): Promise<ActionResult> {
  return toResult("grades", async () => {
    await (await getDb()).call("delete_exam", { p_id: id.parse(examId) });
    revalidatePath("/report-cards", "layout");
  });
}

const classArgs = (examId: string, classId: string) => ({
  p_exam_id: id.parse(examId),
  p_class_id: id.parse(classId),
});

/** 한 반의 성적표를 지운다. 반과 학생은 그대로 있다. */
export async function deleteExamClass(examId: string, classId: string): Promise<ActionResult> {
  return toResult("grades", async () => {
    await (await getDb()).call("delete_exam_class", classArgs(examId, classId));
    revalidatePath("/report-cards", "layout");
  });
}

/** 지운 반의 성적표를 지금 재원생으로 다시 만든다. */
export async function restoreExamClass(examId: string, classId: string): Promise<ActionResult> {
  return toResult("grades", async () => {
    await (await getDb()).call("restore_exam_class", classArgs(examId, classId));
    revalidatePath("/report-cards", "layout");
  });
}

export async function addReportCard(
  examId: string,
  classId: string,
  studentId: string,
): Promise<ActionResult> {
  return toResult("grades", async () => {
    await (
      await getDb()
    ).call("add_report_card", {
      p_exam_id: id.parse(examId),
      p_class_id: id.parse(classId),
      p_student_id: id.parse(studentId),
    });
    revalidatePath("/report-cards", "layout");
  });
}

/** '응시 안 함'을 켜고 끈다. 입력한 내용은 남는다. */
export async function setCardTarget(cardId: string, target: boolean): Promise<ActionResult> {
  return toResult("grades", async () => {
    await (
      await getDb()
    ).call("set_report_card_target", {
      p_id: id.parse(cardId),
      p_target: z.boolean().parse(target),
    });
    revalidatePath("/report-cards", "layout");
  });
}

const score = z.string().transform((value, context) => {
  const parsed = parseScore(value);
  if (parsed !== undefined) return parsed ?? "";
  context.addIssue({ code: "custom", message: "점수는 0~100 또는 X로 입력해 주세요." });
  return z.NEVER;
});
const rating = z.enum(["", ...RATINGS], "평가를 확인해 주세요.");
const book = z.string().max(100, "교재명은 100자까지 적을 수 있습니다.");
const CELL_VALUES = {
  score,
  comment,
  rating_vocabulary: rating,
  rating_homework: rating,
  rating_participation: rating,
  vocab_book: book,
  wg_book: book,
  rl_book: book,
  school_grade: z.enum(["", "1", "2", "3", "4", "5", "6"], "학년을 확인해 주세요."),
  grammar_class: z.union([z.literal(""), id]),
};

const cellSchema = z
  .object({
    cardId: id,
    field: z
      .string()
      .refine((field) => /^(score|comment)\.\w+$/.test(field) || !field.includes("."))
      .refine((field) => Object.hasOwn(CELL_VALUES, field.split(".")[0])),
    value: z.string(),
    expected: z.string(),
  })
  .transform((cell, context) => {
    const parsed = CELL_VALUES[cell.field.split(".")[0] as keyof typeof CELL_VALUES].safeParse(
      cell.value,
    );
    if (parsed.success) return { ...cell, value: parsed.data };
    context.addIssue({ code: "custom", message: parsed.error.issues[0].message });
    return z.NEVER;
  });

export type CellChange = { cardId: string; field: CellField; value: string; expected: string };

/** 다른 사람이 먼저 바꾼 칸은 저장하지 않는다. 화면은 새로 받은 값과 비교해 어긋난 칸을 알린다. */
export async function saveCells(changes: CellChange[]): Promise<ActionResult> {
  return toResult("grades", async () => {
    const cells = z.array(cellSchema).min(1).max(2000).parse(changes);
    await (
      await getDb()
    ).call("save_report_cells", {
      p_changes: cells.map((cell) => ({
        card_id: cell.cardId,
        field: cell.field,
        value: cell.value,
        expected: cell.expected,
      })),
    });
    revalidatePath("/report-cards", "layout");
  });
}

/** 저장된 코멘트를 AI로 다듬는다. 이름은 가려서 보내고, 저장한 과목 수를 돌려준다. */
export async function polishCard(cardId: string, chosen: Subject[]): Promise<ActionResult<number>> {
  try {
    return await toResult("grades", async () => {
      const db = await getDb();
      const [card] = await db.list<{ exam_id: string }>("report_card_list", {
        id: id.parse(cardId),
      });
      const provider = getPolishProvider();
      if (!provider)
        throw new PolishError(
          "AI 다듬기가 아직 연결되지 않았습니다. 원장님께 연결을 요청해 주세요.",
        );
      const [exam, terms, cards, students] = await Promise.all([
        card && getExam(card.exam_id),
        listTerms(),
        card ? listReportCards({ exam_id: card.exam_id }) : [],
        listStudents(),
      ]);
      const target = cards.find((item) => item.id === cardId);
      // 저장할 수 없는 코멘트는 AI에 보내지 않는다.
      if (!exam || !target || terms.find((term) => term.id === exam.term_id)?.status !== "open") {
        throw new PolishError("잠긴 분기이거나 없는 성적표입니다.");
      }
      const comments = subjects.parse(chosen).flatMap((item) => {
        const text = target.comments[item];
        return text ? [{ subject: item, comment: text }] : [];
      });
      if (comments.length === 0) return 0;

      const polished = await polishComments(
        provider,
        comments,
        target.student_name,
        students.map((student) => student.name),
      );
      const saved = await db.call<Subject[]>("save_polished_comments", {
        p_card_id: cardId,
        p_comments: polished,
      });
      revalidatePath("/report-cards", "layout");
      return saved.length;
    });
  } catch (error) {
    if (error instanceof PolishError) return { ok: false, message: error.message };
    throw error;
  }
}

export async function restoreComment(
  cardId: string,
  chosen: Subject,
  expected: string,
): Promise<ActionResult> {
  return toResult("grades", async () => {
    await (
      await getDb()
    ).call("restore_comment", {
      p_card_id: id.parse(cardId),
      p_subject: subject.parse(chosen),
      p_expected: expected,
    });
    revalidatePath("/report-cards", "layout");
  });
}

const awardSchema = z.object({
  examId: id,
  classId: id,
  criteria: z.enum(AWARD_CRITERIA),
  topN: z.number().int().min(1).max(50),
});

export async function confirmAward(
  input: z.input<typeof awardSchema> & { ranking: AwardRank[] },
): Promise<ActionResult> {
  return toResult("grades", async () => {
    const award = awardSchema.parse(input);
    await (
      await getDb()
    ).call("confirm_award", {
      p_exam_id: award.examId,
      p_class_id: award.classId,
      p_criteria: award.criteria,
      p_top_n: award.topN,
      p_expected_ranking: input.ranking,
    });
    revalidatePath("/report-cards", "layout");
  });
}

/** 본 과목이 다른 학생을 총점·평균 순위에 넣을지 저장한다. */
export async function setAwardChoice(cardId: string, choice: AwardChoice): Promise<ActionResult> {
  return toResult("grades", async () => {
    await (
      await getDb()
    ).call("set_award_choice", {
      p_card_id: id.parse(cardId),
      p_choice: z.enum(["include", "exclude"]).parse(choice),
    });
    revalidatePath("/report-cards", "layout");
  });
}

export async function cancelAward(awardId: string): Promise<ActionResult> {
  return toResult("grades", async () => {
    await (await getDb()).call("cancel_award", { p_id: id.parse(awardId) });
    revalidatePath("/report-cards", "layout");
  });
}

const importRating = z.enum(RATINGS).nullable();
const importText = z.string().max(100).nullable();
const importSubject = z.object({
  score: z
    .string()
    .nullable()
    .refine((value) => value === null || parseScore(value) === value),
  comment: comment.nullable(),
});
const importSchema = z.object({
  examId: id,
  enrolledAt: date,
  overwrite: z.boolean(),
  newClasses: z
    .array(
      z.object({
        kind: z.enum(["regular", "grammar"]),
        name: requiredText("반 이름이 없습니다."),
        level_id: id.nullable(),
        days: importText,
        time_slot: importText,
      }),
    )
    .max(100),
  rows: z
    .array(
      z.object({
        student_id: id.nullable(),
        name: requiredText("이름이 없는 학생이 있습니다."),
        legacy_id: importText,
        school_grade: z.number().int().min(1).max(6).nullable(),
        class_name: z.string().min(1),
        grammar_class_name: importText,
        vocab_book: importText,
        wg_book: importText,
        rl_book: importText,
        rating_vocabulary: importRating,
        rating_homework: importRating,
        rating_participation: importRating,
        subjects: z.object({
          writing: importSubject,
          grammar: importSubject,
          reading: importSubject,
          listening: importSubject,
        }),
      }),
    )
    .min(1, "가져올 학생이 없습니다.")
    .max(1000, "한 번에 1000명까지 가져올 수 있습니다."),
});

export type ImportInput = z.input<typeof importSchema>;

export async function importScores(
  input: ImportInput,
): Promise<ActionResult<{ cards: number; new_students: number }>> {
  return toResult("grades", async () => {
    const data = importSchema.parse(input);
    const result = await (
      await getDb()
    ).call<{ cards: number; new_students: number }>("import_report_cards", {
      p_exam_id: data.examId,
      p_new_classes: data.newClasses,
      p_rows: data.rows,
      p_enrolled_at: data.enrolledAt,
      p_overwrite: data.overwrite,
    });
    revalidatePath("/", "layout");
    return result;
  });
}
