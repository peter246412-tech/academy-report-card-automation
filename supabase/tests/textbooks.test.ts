import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, expectRejected, runFile, setClaims } from "./database";

// 가상 계정은 preview/seed.sql과 같다.
const ADMIN = "00000000-0000-4000-8000-000000000000";
const TEACHER = "00000000-0000-4000-8000-0000000000a1";
const DESK = "00000000-0000-4000-8000-0000000000a2";
const ASSISTANT = "00000000-0000-4000-8000-0000000000a3";
const WAITING = "00000000-0000-4000-8000-0000000000a4";
const PAGES = JSON.stringify([
  { unit_no: 1, unit_title: "A Red Hat", text: "Tom has a red hat." },
  { unit_no: null, unit_title: null, text: "" },
]);

let db: PGlite;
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
  // 미리보기용 가상 교재는 비우고 시작한다. 끝나면 되돌린다.
  await db.exec("begin; delete from public.textbooks");
  await as(ASSISTANT);
});
afterEach(async () => {
  await db.exec("rollback");
});

const value = async <T>(sql: string, params: unknown[] = []) =>
  Object.values((await db.query<Record<string, T>>(sql, params)).rows[0])[0];
const add = (area = "reading", name = "가상리딩 9Z") =>
  value<string>("select save_textbook(null, $1, $2, null, null)", [area, name]);
const saveBody = (id: string, append = false, path: string | null = "a/1.pdf") =>
  value<string | null>("select save_textbook_body($1, $2, $3, $4, $5)", [
    id,
    PAGES,
    append,
    path,
    path && "가상.pdf",
  ]);

it("처음 넣는 시험 양식은 문항 수가 구성의 합과 같고 지문별 문항 수도 맞는다", async () => {
  const { rows } = await db.query<{
    name: string;
    question_count: number;
    sections: { count: number; passages?: number[] }[];
  }>("select name, question_count, sections from exam_templates");
  expect(rows).toHaveLength(10);
  const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
  for (const { name, question_count, sections } of rows) {
    expect([name, sum(sections.map((item) => item.count))]).toEqual([name, question_count]);
    for (const { count, passages } of sections) if (passages) expect(sum(passages)).toBe(count);
  }
});

describe("교재", () => {
  it("띄어쓰기만 다른 이름은 같은 영역에 한 번만 등록한다", async () => {
    await add();
    await expectRejected(
      db,
      "select save_textbook(null, 'reading', '가상 리딩 9z', null, null)",
      /textbooks_name/,
    );
    await add("listening", "가상리딩 9Z");
  });

  it("다른 영역의 양식은 기본 양식으로 고를 수 없다", async () => {
    await expectRejected(
      db,
      `select save_textbook(null, 'reading', '가상', id, null) from exam_templates
       where name = '포인트그래머'`,
      /textbooks_template_area/,
    );
  });

  it("본문을 바꾸면 예전 원본 경로를 돌려주고, 더하면 뒤에 붙인다", async () => {
    const id = await add();
    expect(await saveBody(id)).toBeNull();
    expect(await saveBody(id, true, null)).toBeNull();
    const { rows } = await db.query(
      "select page_no, unit_no from textbook_pages where textbook_id = $1 order by page_no",
      [id],
    );
    expect(rows).toEqual([
      { page_no: 1, unit_no: 1 },
      { page_no: 2, unit_no: null },
      { page_no: 3, unit_no: 1 },
      { page_no: 4, unit_no: null },
    ]);
    expect(await value("select file_path from textbooks where id = $1", [id])).toBe("a/1.pdf");
    expect(await saveBody(id, false, "a/2.pdf")).toBe("a/1.pdf");
    expect(await value("select page_count from textbook_list where id = $1", [id])).toBe(2);
    expect(await value("select delete_textbook($1)", [id])).toEqual(["a/2.pdf"]);
    expect(await value("select count(*)::int from textbook_pages")).toBe(0);
  });

  it("본문이 있는 교재는 본문을 쓰지 않는 영역으로 옮길 수 없다", async () => {
    const id = await add();
    await saveBody(id);
    await expectRejected(
      db,
      `select save_textbook(id, 'listening', name, null, updated_at) from textbooks`,
      /textbook_has_body/,
    );
    await db.query("select save_textbook(id, 'grammar', name, null, updated_at) from textbooks");
    const words = await add("vocabulary", "가상 단어");
    await expectRejected(
      db,
      "select save_textbook_body($1, '[]', false, null, null)",
      /stale_data/,
      [words],
    );
  });

  it("한 쪽의 글을 고치고, 그 사이 바뀌었으면 막는다", async () => {
    const id = await add();
    await saveBody(id);
    const page = await value("select id from textbook_pages where page_no = 1");
    await db.query(
      "select save_textbook_page(id, 'Tom has a blue hat.', 1, updated_at) from textbook_pages where id = $1",
      [page],
    );
    const { rows } = await db.query("select body, unit_title from textbook_pages where id = $1", [
      page,
    ]);
    expect(rows).toEqual([{ body: "Tom has a blue hat.", unit_title: "A Red Hat" }]);
    await expectRejected(db, "select save_textbook_page($1, 'x', 1, '2000-01-01')", /stale_data/, [
      page,
    ]);
  });
});

describe("권한", () => {
  const file = "insert into storage.objects (bucket_id, name) values ('textbooks', 'a.pdf')";

  it.each([
    ["원장", ADMIN],
    ["선생님", TEACHER],
    ["조교", ASSISTANT],
  ])("%s은 교재와 원본 파일을 넣고 지울 수 있다", async (_, uid) => {
    await as(uid);
    const id = await add();
    await db.query(file);
    expect((await db.query("delete from storage.objects returning id")).rows).toHaveLength(1);
    await db.query("select delete_textbook($1)", [id]);
  });

  it("데스크실장은 보기만 하고, 승인되지 않은 계정은 보지도 못한다", async () => {
    const id = await add();
    await saveBody(id);
    await db.query(file);
    for (const [uid, visible] of [
      [DESK, 1],
      [WAITING, 0],
    ] as const) {
      await as(uid);
      for (const table of ["textbooks", "textbook_pages where page_no = 1", "storage.objects"]) {
        expect(await value(`select count(*)::int from ${table}`)).toBe(visible);
      }
      await expectRejected(
        db,
        "select save_textbook(null, 'reading', '침입', null, null)",
        /row-level security/,
      );
      await expectRejected(db, file, /row-level security/);
      await expectRejected(db, "select delete_textbook($1)", /stale_data/, [id]);
      expect((await db.query("delete from storage.objects returning id")).rows).toHaveLength(0);
    }
    await db.exec("set local role anon");
    await expectRejected(db, "select * from textbooks", /permission denied/);
    expect(await value("select count(*)::int from storage.objects")).toBe(0);
  });
});
