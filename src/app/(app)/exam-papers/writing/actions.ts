"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toResult, type ActionResult } from "@/lib/action-result";
import { listClasses, listStudents } from "@/lib/data/school";
import {
  getWritingStudent,
  listSentences,
  listWritingClasses,
  type WritingStudentRow,
} from "@/lib/data/writing";
import { getDb } from "@/lib/db";
import { cleanText, id, requiredText } from "@/lib/validation";
import { checkQuestions, drawQuestions, replaceQuestion, type Question } from "@/lib/writing/paper";
import type { Sentence } from "@/lib/writing/sentences";
import { isUnit, parseRange, rangeProblem, sortUnits } from "@/lib/writing/units";

const refresh = () => revalidatePath("/exam-papers", "layout");
const sentenceText = (message: string) =>
  z.string().transform(cleanText).pipe(z.string().min(1, message).max(300, "문장이 너무 깁니다."));
const korean = sentenceText("한국어 문제를 적어 주세요.");
const english = sentenceText("영어 정답을 적어 주세요.");
const unit = z.string().refine(isUnit, "단원은 1-1처럼 적어 주세요.");

// 문장 은행 -------------------------------------------------------------------

const importSchema = z
  .array(
    z.object({ unit, sort_no: z.int().min(1).max(999), korean, english, excluded: z.boolean() }),
  )
  .min(1, "가져올 문장이 없습니다.")
  .max(5000, "한 번에 5000문장까지 가져올 수 있습니다.");

export async function importSentences(
  input: z.input<typeof importSchema>,
): Promise<ActionResult<number>> {
  return toResult("papers", async () => {
    const count = await (
      await getDb()
    ).call<number>("import_writing_sentences", { p_sentences: importSchema.parse(input) });
    refresh();
    return count;
  });
}

const sentenceSchema = z.object({
  id: id.nullable(),
  unit,
  korean,
  english,
  excluded: z.boolean(),
  updatedAt: z.string().nullable(),
});

export async function saveSentence(input: z.input<typeof sentenceSchema>): Promise<ActionResult> {
  return toResult("papers", async () => {
    const sentence = sentenceSchema.parse(input);
    await (
      await getDb()
    ).call("save_writing_sentence", {
      p_id: sentence.id,
      p_unit: sentence.unit,
      p_korean: sentence.korean,
      p_english: sentence.english,
      p_excluded: sentence.excluded,
      p_expected_updated_at: sentence.updatedAt,
    });
    refresh();
  });
}

export async function deleteSentence(sentenceId: string, updatedAt: string): Promise<ActionResult> {
  return toResult("papers", async () => {
    await (
      await getDb()
    ).call("delete_writing_sentence", {
      p_id: id.parse(sentenceId),
      p_expected_updated_at: z.string().parse(updatedAt),
    });
    refresh();
  });
}

// 시험지 ----------------------------------------------------------------------

const testSchema = z.object({
  /** 있으면 그 시험지에 학생을 더한다. */
  testId: id.nullable(),
  termId: id,
  title: requiredText("시험명을 적어 주세요. 예: Alpha 10월 Mid-term"),
  classes: z
    .array(
      z.object({
        classId: id.nullable(),
        name: requiredText("반 이름이 비어 있습니다."),
        reading: z.string().max(1000),
        students: z
          .array(
            z.object({
              studentId: id.nullable(),
              name: requiredText("학생 이름이 비어 있습니다."),
              range: z.string().max(100),
            }),
          )
          .min(1),
      }),
    )
    .min(1, "출제할 학생이 없습니다."),
});

const issue = (message: string) =>
  new z.ZodError([{ code: "custom", message, path: [], input: undefined }]);

/** 뽑은 문항을 다시 확인하고 문장 번호만 넘긴다. 글은 DB가 문장 은행에서 옮긴다. */
function draw(units: string[], bank: Sentence[]): string[] | null {
  const result = drawQuestions(units, bank);
  if (!result.ok) return null;
  const { errors } = checkQuestions(units, result.sentences.map(toQuestion), bank);
  if (errors.length > 0) throw new Error(`출제 검증 실패: ${errors.join(" ")}`);
  return result.sentences.map((sentence) => sentence.id);
}
const toQuestion = (sentence: Sentence): Question => ({
  sentence_id: sentence.id,
  unit: sentence.unit,
  korean: sentence.korean,
  english: sentence.english,
});

function toUnits(range: string, name: string, bank: Sentence[]): string[] {
  const problem = rangeProblem(range, sortUnits(bank.map((item) => item.unit)));
  if (problem) throw issue(`${name}: ${problem}.`);
  return parseRange(range)!;
}

export async function saveWritingTest(
  input: z.input<typeof testSchema>,
): Promise<ActionResult<string>> {
  return toResult("papers", async () => {
    const test = testSchema.parse(input);
    const [bank, classes, students] = await Promise.all([
      listSentences(),
      listClasses(),
      listStudents(),
    ]);
    const saved = await (
      await getDb()
    ).call<string>("save_writing_test", {
      p_id: test.testId,
      p_term_id: test.termId,
      p_title: test.title,
      p_classes: test.classes.map((item) => ({
        class_id: item.classId,
        class_name: classes.find((known) => known.id === item.classId)?.name ?? item.name,
        reading_range: item.reading.trim(),
        students: item.students.map((student) => {
          const units = toUnits(student.range, student.name, bank);
          return {
            student_id: student.studentId,
            student_name:
              students.find((known) => known.id === student.studentId)?.name ?? student.name,
            units,
            sentence_ids: draw(units, bank),
          };
        }),
      })),
    });
    refresh();
    return saved;
  });
}

const saveQuestions = async (
  items: { id: string; updated_at: string; units: string[]; sentence_ids: string[] | null }[],
) => (await getDb()).call("save_writing_questions", { p_items: items });

const target = (student: WritingStudentRow) => ({
  id: student.id,
  updated_at: student.updated_at,
  units: student.units,
});

async function findStudent(studentRowId: string, updatedAt: string): Promise<WritingStudentRow> {
  const student = await getWritingStudent(id.parse(studentRowId));
  if (!student || student.updated_at !== updatedAt) {
    throw issue("다른 곳에서 먼저 바뀌었습니다. 새로고침한 뒤 다시 해 주세요.");
  }
  return student;
}

/** 한 학생의 범위를 바꾸거나 같은 범위로 다시 출제한다. */
export async function redrawStudent(
  studentRowId: string,
  updatedAt: string,
  range: string,
): Promise<ActionResult> {
  return toResult("papers", async () => {
    const [student, bank] = await Promise.all([
      findStudent(studentRowId, updatedAt),
      listSentences(),
    ]);
    const units = toUnits(range, student.student_name, bank);
    const result = drawQuestions(units, bank);
    if (!result.ok) throw issue(`${result.reason} 바꾸지 않았습니다.`);
    await saveQuestions([{ ...target(student), units, sentence_ids: draw(units, bank) }]);
    refresh();
  });
}

/** 아직 못 한 학생만, 또는 모두 다시 출제한다. 돌려주는 값은 새로 출제한 학생 수. */
export async function redrawTest(
  testId: string,
  which: "undrawn" | "all",
): Promise<ActionResult<number>> {
  return toResult("papers", async () => {
    const [classes, bank] = await Promise.all([
      listWritingClasses(id.parse(testId)),
      listSentences(),
    ]);
    const items = classes
      .flatMap((item) => item.students)
      .filter((student) => which === "all" || !student.questions)
      .map((student) => ({ ...target(student), sentence_ids: draw(student.units, bank) }))
      // 배분을 지킬 수 없는 학생은 지금 문항을 그대로 둔다.
      .filter((item) => item.sentence_ids);
    if (items.length === 0) {
      throw issue("새로 출제할 수 있는 학생이 없습니다. 이유를 확인해 주세요.");
    }
    await saveQuestions(items);
    refresh();
    return items.length;
  });
}

/** 출제한 뒤 문장 은행에서 고친 글을 반영한다. 문항과 순서는 그대로다. */
export async function applySentenceEdits(testId: string): Promise<ActionResult<number>> {
  return toResult("papers", async () => {
    const [classes, bank] = await Promise.all([
      listWritingClasses(id.parse(testId)),
      listSentences(),
    ]);
    const items = classes
      .flatMap((item) => item.students)
      .filter(
        (student) =>
          student.questions &&
          checkQuestions(student.units, student.questions, bank).changed.length > 0,
      )
      .map((student) => ({
        ...target(student),
        sentence_ids: student.questions!.map((question) => question.sentence_id),
      }));
    await saveQuestions(items);
    refresh();
    return items.length;
  });
}

/** 한 문항만 같은 단원의 다른 문장으로 바꾼다. 채점지도 함께 바뀐다. */
export async function replaceOneQuestion(
  studentRowId: string,
  updatedAt: string,
  index: number,
): Promise<ActionResult> {
  return toResult("papers", async () => {
    const [student, bank] = await Promise.all([
      findStudent(studentRowId, updatedAt),
      listSentences(),
    ]);
    const next = replaceQuestion(student.questions ?? [], z.int().parse(index), bank);
    if (!next) {
      throw issue(
        `${index + 1}번은 바꿀 수 없습니다. 같은 단원에 아직 안 낸 문장이 없습니다. 문장 은행에 문장을 더하거나 [출제 제외]를 풀어 주세요.`,
      );
    }
    await saveQuestions([{ ...target(student), sentence_ids: next }]);
    refresh();
  });
}

export async function removeStudent(studentRowId: string): Promise<ActionResult> {
  return toResult("papers", async () => {
    await (await getDb()).call("remove_writing_test_student", { p_id: id.parse(studentRowId) });
    refresh();
  });
}

export async function deleteWritingTest(testId: string): Promise<ActionResult> {
  return toResult("papers", async () => {
    await (await getDb()).call("delete_writing_test", { p_id: id.parse(testId) });
    refresh();
  });
}
