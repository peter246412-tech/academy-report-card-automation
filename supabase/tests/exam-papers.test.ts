import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { createDatabase, expectRejected, runFile, setClaims } from "./database";

// 가상 계정은 preview/seed.sql과 같다.
const TEACHER = "00000000-0000-4000-8000-0000000000a1";
const DESK = "00000000-0000-4000-8000-0000000000a2";
const ASSISTANT = "00000000-0000-4000-8000-0000000000a3";
const WAITING = "00000000-0000-4000-8000-0000000000a4";

let db: PGlite;
let book: string;
beforeAll(async () => {
  db = await createDatabase();
  await runFile(db, "preview/seed.sql");
}, 30_000);
afterAll(() => db.close());

async function as(uid: string) {
  await setClaims(db, uid);
  await db.exec("set local role authenticated");
}
beforeEach(async () => {
  await db.exec("begin; delete from public.textbooks");
  await as(ASSISTANT);
  book = await value("select save_textbook(null, 'reading', '가상리딩 9Z', null, null)");
});
afterEach(async () => {
  await db.exec("rollback");
});

const value = async <T>(sql: string, params: unknown[] = []) =>
  Object.values((await db.query<Record<string, T>>(sql, params)).rows[0])[0];
const SAVE =
  "select save_exam_paper(null, $1, $2, $3, $4, $5, 'first', false, $6, '가상.pdf', null)";
const add = (path = "1.pdf", name: string | null = "Midterm", textbook = book) =>
  value<string>(SAVE, [textbook, "unit", 1, 6, name, path]);

it("올린 시험지의 범위와 이름을 고치고, 그 사이 바뀌었으면 막는다", async () => {
  const id = await add();
  await db.query(
    `select save_exam_paper(id, textbook_id, 'page', 12, 40, null, 'all', true, null, null, updated_at)
     from exam_papers`,
  );
  const { rows } = await db.query(
    "select range_kind, range_from, range_to, name, name_fields, shrink, file_path from exam_papers",
  );
  expect(rows).toEqual([
    {
      range_kind: "page",
      range_from: 12,
      range_to: 40,
      name: null,
      name_fields: "all",
      shrink: true,
      file_path: "1.pdf",
    },
  ]);
  await expectRejected(
    db,
    "select save_exam_paper($1, null, 'all', null, null, null, 'none', false, null, null, '2000-01-01')",
    /stale_data/,
    [id],
  );
});

it.each([
  ["끝이 처음보다 앞섬", "unit", 6, 1],
  ["번호가 없음", "unit", null, null],
  ["책 전체에 번호가 있음", "all", 1, 2],
])("범위가 맞지 않으면 저장하지 않는다: %s", async (_, kind, from, to) => {
  await expectRejected(db, SAVE, /exam_papers_range/, [book, kind, from, to, null, "1.pdf"]);
});

it("시험지를 만들지 않는 영역의 교재에는 올릴 수 없고, 시험지가 있으면 그 영역으로 옮길 수 없다", async () => {
  const words = await value<string>(
    "select save_textbook(null, 'vocabulary', '가상 단어', null, null)",
  );
  await expectRejected(db, SAVE, /stale_data/, [words, "unit", 1, 2, null, "1.pdf"]);
  await add();
  await expectRejected(
    db,
    "select save_textbook(id, 'listening', name, null, updated_at) from textbooks where area = 'reading'",
    /textbook_has_body/,
  );
});

it("복제하면 원본을 함께 쓰고, 마지막 시험지를 지울 때만 원본 경로를 돌려준다", async () => {
  const id = await add();
  const copy = await value<string>("select copy_exam_paper($1)", [id]);
  expect(await value("select name from exam_papers where id = $1", [copy])).toBe(
    "Midterm (복사본)",
  );
  expect(await value("select paper_count from textbook_list where id = $1", [book])).toBe(2);
  expect(await value("select delete_exam_paper($1)", [id])).toBeNull();
  expect(await value("select delete_exam_paper($1)", [copy])).toBe("1.pdf");
  await expectRejected(db, "select delete_exam_paper($1)", /stale_data/, [copy]);
  await expectRejected(db, "select copy_exam_paper($1)", /stale_data/, [copy]);

  const unnamed = await add("2.pdf", null);
  const long = await add("3.pdf", "가".repeat(100));
  for (const [source, name] of [
    [unnamed, "(복사본)"],
    [long, `${"가".repeat(94)}(복사본)`],
  ]) {
    const made = await value("select copy_exam_paper($1)", [source]);
    expect(await value("select name from exam_papers where id = $1", [made])).toBe(name);
  }
});

it("교재를 지우면 시험지도 지워지고 원본 경로를 한 번씩만 돌려준다", async () => {
  await db.query("select save_textbook_body($1, '[]', false, 'book.pdf', '교재.pdf')", [book]);
  await db.query("select copy_exam_paper($1)", [await add("1.pdf")]);
  await add("2.pdf");
  const paths = await value<string[]>("select delete_textbook($1)", [book]);
  expect(paths.sort()).toEqual(["1.pdf", "2.pdf", "book.pdf"]);
  expect(await value("select count(*)::int from exam_papers")).toBe(0);
  const empty = await value("select save_textbook(null, 'grammar', '가상 문법', null, null)");
  expect(await value("select delete_textbook($1)", [empty])).toEqual([]);
});

it("선생님은 올리고, 데스크실장은 보기만 하고, 승인되지 않은 계정은 보지도 못한다", async () => {
  await as(TEACHER);
  const id = await add();
  for (const [uid, visible] of [
    [DESK, 1],
    [WAITING, 0],
  ] as const) {
    await as(uid);
    expect(await value("select count(*)::int from exam_papers")).toBe(visible);
    await expectRejected(db, "select delete_exam_paper($1)", /stale_data/, [id]);
    await expectRejected(
      db,
      "insert into exam_papers (textbook_id, range_kind, file_path, file_name) values ($1, 'all', 'x.pdf', 'x')",
      /row-level security/,
      [book],
    );
  }
  await db.exec("set local role anon");
  await expectRejected(db, "select * from exam_papers", /permission denied/);
});
