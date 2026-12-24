import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, expectRejected, runFile, setClaims } from "./database";

const ADMIN = "00000000-0000-4000-8000-000000000000";
let db: PGlite;
const rows = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
  (await db.query<T>(sql, params)).rows;
const value = async <T>(sql: string, params: unknown[] = []) =>
  Object.values((await rows(sql, params))[0])[0] as T;

const SAVE = "select save_writing_test($1, $2, $3, $4)";
let term: string;
let ids: string[];
const named = (table: string, name: string) =>
  value<string>(`select id from ${table} where name = $1 order by id limit 1`, [name]);
const classOf = async (name: string, students: string[], sentenceIds: string[] | null = ids) => ({
  class_id: await named("classes", name),
  class_name: name,
  reading_range: "",
  students: await Promise.all(
    students.map(async (student) => ({
      student_id: await named("students", student),
      student_name: student,
      units: ["1-1", "1-2"],
      sentence_ids: sentenceIds,
    })),
  ),
});
const create = async (...classes: unknown[]) =>
  value<string>(SAVE, [null, term, "가상 시험", JSON.stringify(classes)]);
const students = (test: string) =>
  rows<{ id: string; student_name: string; updated_at: string; questions: unknown[] | null }>(
    `select s.*, s.updated_at::text from writing_test_students s
     join writing_test_classes c on c.id = s.test_class_id
     where s.test_id = $1 order by c.sort_no, s.sort_no`,
    [test],
  );

beforeAll(async () => {
  db = await createDatabase();
  await runFile(db, "preview/seed.sql");
}, 30_000);
afterAll(() => db.close());
beforeEach(async () => {
  await db.exec("begin");
  await setClaims(db, ADMIN);
  await db.exec("set local role authenticated");
  term = await value("select id from terms where status = 'open'");
  ids = (
    await rows<{ id: string }>(
      `select id from writing_sentences
       where unit = '1-1' and sort_no <= 12 or unit = '1-2' and sort_no <= 13`,
    )
  ).map((row) => row.id);
});
afterEach(async () => {
  await db.exec("rollback");
});

describe("문장 은행", () => {
  const run = "select import_writing_sentences($1)";
  const sentence = (unit: string, sort_no: number) => ({
    unit,
    sort_no,
    korean: `새 문장 ${sort_no}.`,
    english: `New ${sort_no}.`,
    excluded: sort_no === 2,
  });

  it("없는 단원만 넣고, 이미 있는 단원은 고친 내용을 지킨다", async () => {
    const file = JSON.stringify([sentence("1-1", 1), sentence("6-4", 1), sentence("6-4", 2)]);
    expect(await value(run, [file])).toBe(2);
    expect(await value(run, [file])).toBe(0);
    expect(
      await rows(
        "select korean, excluded from writing_sentences where unit = '6-4' order by sort_no",
      ),
    ).toEqual([
      { korean: "새 문장 1.", excluded: false },
      { korean: "새 문장 2.", excluded: true },
    ]);
    expect(await value("select count(*)::int from writing_sentences where unit = '1-1'")).toBe(20);
  });

  it("문장을 더하면 단원 끝에 놓이고, 먼저 바뀐 문장은 덮어쓰지 않는다", async () => {
    const save = "select save_writing_sentence($1, '1-1', $2, 'Fixed.', false, $3)";
    const added = await value<string>(save, [null, "더한 문장.", null]);
    expect(await value("select sort_no from writing_sentences where id = $1", [added])).toBe(21);
    await expectRejected(db, save, /stale_data/, [added, "고친 문장.", "2020-01-01"]);
    await expectRejected(db, save, /violates check/, [null, "  ", null]);
  });
});

describe("Writing 시험지", () => {
  it("문항은 문장 은행의 원문을 정한 순서대로 옮기고, 은행을 고쳐도 바뀌지 않는다", async () => {
    const test = await create(await classOf("Beginner1", ["박샘플"]));
    const [before] = await students(test);
    expect(before.questions).toHaveLength(25);
    const source = await rows<{ id: string; korean: string; english: string }>(
      "select id, korean, english from writing_sentences",
    );
    expect(before.questions).toMatchObject(
      ids.map((id) => {
        const { korean, english } = source.find((row) => row.id === id)!;
        return { sentence_id: id, korean, english };
      }),
    );
    await db.query(
      "select save_writing_sentence(id, unit, '바뀐 문장.', english, false, updated_at) from writing_sentences where id = $1",
      [ids[0]],
    );
    expect((await students(test))[0].questions).toEqual(before.questions);
  });

  it("25문항이 아니거나 같은 문제가 있으면 저장하지 않는다", async () => {
    for (const wrong of [
      ids.slice(1),
      [...ids.slice(1), ids[1]],
      [...ids.slice(1), "00000000-0000-4000-8000-00000000ffff"],
    ]) {
      const item = await classOf("Beginner1", ["박샘플"], wrong);
      await expectRejected(db, SAVE, /writing_questions_invalid/, [
        null,
        term,
        "가상 시험",
        JSON.stringify([item]),
      ]);
    }
  });

  it("학생을 더하면 있던 학생은 그대로 두고 그 반의 맨 뒤에 놓는다", async () => {
    const test = await create(
      await classOf("Beginner1", ["박샘플"]),
      await classOf("Starter1", ["이예시"], null),
    );
    const before = await students(test);
    expect(
      await rows("select class_count, student_count, undrawn_count from writing_test_list"),
    ).toEqual([{ class_count: 2, student_count: 2, undrawn_count: 1 }]);

    const more = { ...(await classOf("Beginner1", ["최보기"])), reading_range: "가상 읽기 1~3" };
    const unlisted = {
      class_id: null,
      class_name: "새반",
      students: [{ student_id: null, student_name: "명단없음", units: ["1-1"], sentence_ids: ids }],
    };
    await db.query(SAVE, [test, null, null, JSON.stringify([more, unlisted, unlisted])]);
    const after = await students(test);
    expect(after.map((s) => s.student_name)).toEqual([
      "박샘플",
      "최보기",
      "이예시",
      "명단없음",
      "명단없음",
    ]);
    expect(after.filter((s) => before.some((b) => b.id === s.id))).toEqual(before);
    expect(
      await rows("select class_name, reading_range from writing_test_classes order by sort_no"),
    ).toEqual([
      { class_name: "Beginner1", reading_range: "가상 읽기 1~3" },
      { class_name: "Starter1", reading_range: "" },
      { class_name: "새반", reading_range: "" },
    ]);
    await expectRejected(db, SAVE, /writing_test_students_once/, [
      test,
      null,
      null,
      JSON.stringify([more]),
    ]);
  });

  it("다시 출제할 때 한 명이라도 먼저 바뀌었으면 모두 그대로 둔다", async () => {
    const test = await create(await classOf("Beginner1", ["박샘플", "최보기"], null));
    const [first, second] = await students(test);
    const item = ({ id }: { id: string }, updated_at: string) => ({
      id,
      updated_at,
      units: ["1-1", "1-2"],
      sentence_ids: ids,
    });
    const save = "select save_writing_questions($1)";
    await expectRejected(db, save, /stale_data/, [
      JSON.stringify([item(first, first.updated_at), item(second, "2020-01-01")]),
    ]);
    expect((await students(test)).every((s) => s.questions === null)).toBe(true);
    await db.query(save, [JSON.stringify([item(first, first.updated_at)])]);
    expect((await students(test)).map((s) => s.questions?.length)).toEqual([25, undefined]);
  });

  it("학생을 빼면 빈 반도 없어지고, 시험지를 지우면 모두 지워진다", async () => {
    const test = await create(
      await classOf("Beginner1", ["박샘플"]),
      await classOf("Starter1", ["이예시"]),
    );
    const [first] = await students(test);
    await db.query("select remove_writing_test_student($1)", [first.id]);
    expect(await rows("select class_name from writing_test_classes")).toEqual([
      { class_name: "Starter1" },
    ]);
    await expectRejected(db, "select remove_writing_test_student($1)", /stale_data/, [first.id]);
    await db.query("select delete_writing_test($1)", [test]);
    expect(await rows("select 1 from writing_test_students")).toEqual([]);
  });

  it("같은 분기에 같은 이름은 만들 수 없고, 잠긴 분기의 시험지는 고칠 수 없다", async () => {
    const test = await create(await classOf("Beginner1", ["박샘플"], null));
    await expectRejected(db, SAVE, /writing_tests_title/, [null, term, "가상 시험", "[]"]);
    const [student] = await students(test);
    await db.query("select lock_term($1)", [term]);
    const more = JSON.stringify([await classOf("Starter1", ["이예시"])]);
    await expectRejected(db, SAVE, /term_locked/, [test, null, null, more]);
    await expectRejected(db, SAVE, /term_locked/, [null, term, "다른 이름", "[]"]);
    await expectRejected(db, "select remove_writing_test_student($1)", /term_locked/, [student.id]);
    await expectRejected(db, "select delete_writing_test($1)", /term_locked/, [test]);
    await expectRejected(db, "select save_writing_questions($1)", /term_locked/, [
      JSON.stringify([
        { id: student.id, updated_at: student.updated_at, units: ["1-1"], sentence_ids: ids },
      ]),
    ]);
  });
});
