import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, expectRejected, runFile, setClaims } from "./database";

const ADMIN = "00000000-0000-4000-8000-000000000000";
const TEACHER = "00000000-0000-4000-8000-000000000007";

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
  await runFile(db, "preview/seed.sql");
  await db.exec(`
    insert into staff_allowlist (email, name) values ('teacher@example.com', '가상 선생님');
    insert into auth.users (id, email) values ('${TEACHER}', 'teacher@example.com');
  `);
}, 30_000);
afterAll(() => db.close());

beforeEach(async () => {
  await db.exec("begin");
  await setClaims(db, ADMIN);
  await db.exec("set local role authenticated");
});
afterEach(async () => {
  await db.exec("rollback");
});

async function one<T>(sql: string, params: unknown[] = []) {
  return (await db.query<T>(sql, params)).rows[0];
}
const addTeacher = async (name: string, email: string | null = null) =>
  (await one<{ id: string }>("select save_teacher(null, $1, $2, 'assistant', true, null) as id", [name, email]))
    .id;
const classId = async (name: string) =>
  (await one<{ id: string }>("select id from classes where name = $1", [name])).id;

const ASSIGN = "select set_class_teacher($1, $2, $3)";

describe("선생님", () => {
  it("이름만으로 등록할 수 있고, 직원 계정은 저절로 나온다", async () => {
    await addTeacher("이름만");
    const { rows } = await db.query(
      "select name, has_account, role from teacher_list where name in ('이름만', '가상 선생님') order by name",
    );
    expect(rows).toEqual([
      { name: "가상 선생님", has_account: true, role: "teacher" },
      { name: "이름만", has_account: false, role: "assistant" },
    ]);
    await expectRejected(
      db,
      "select save_teacher(null, '이름만', null, 'teacher', true, null)",
      /teachers_active_name_key/,
    );
  });

  it("담당을 바꾸면 누가 누구로 바꿨는지 남고, 이력은 고칠 수 없다", async () => {
    const [first, second, target] = [
      await addTeacher("첫째"),
      await addTeacher("둘째"),
      await classId("Inter1"),
    ];
    const before = (
      await one<{ teacher_id: string | null }>("select teacher_id from classes where id = $1", [
        target,
      ])
    ).teacher_id;
    await db.query(ASSIGN, [target, first, before]);
    await db.query(ASSIGN, [target, second, first]);
    await db.query(ASSIGN, [target, null, second]);
    await expectRejected(db, ASSIGN, /stale_data/, [target, first, second]);

    const { rows } = await db.query(
      `select from_name, to_name, changed_by_name from class_teacher_changes
       where class_id = $1 and (from_name in ('첫째', '둘째'))`,
      [target],
    );
    expect(rows).toHaveLength(2);
    expect(rows).toContainEqual({
      from_name: "첫째",
      to_name: "둘째",
      changed_by_name: "미리보기",
    });
    expect(rows).toContainEqual({ from_name: "둘째", to_name: null, changed_by_name: "미리보기" });
    await expectRejected(db, "delete from class_teacher_history", /permission denied/);
    await expectRejected(
      db,
      "update class_teacher_history set to_teacher_id = null",
      /permission denied/,
    );
  });

  it("반을 맡은 선생님은 뺄 수 없고, 뺀 선생님에게는 반을 맡길 수 없다", async () => {
    const teacher = await addTeacher("담당자");
    const target = await classId("A");
    const remove = `select save_teacher(id, name, email, role, false, updated_at) from teachers where id = '${teacher}'`;
    await db.query("update classes set teacher_id = $2 where id = $1", [target, teacher]);
    await expectRejected(db, remove, /teacher_has_classes/);
    await db.query(ASSIGN, [target, null, teacher]);
    await db.query(remove);
    await expectRejected(db, ASSIGN, /teacher_not_active/, [target, teacher, null]);
  });
});

describe("허용 이메일", () => {
  it("원장은 추가하고 지울 수 있지만 마지막 원장은 지울 수 없다", async () => {
    await db.query("select add_staff(' New@Example.com ', '새 직원', 'teacher')");
    await db.query("select remove_staff('new@example.com')");
    await expectRejected(db, "select remove_staff('preview@example.com')", /last_admin/);
  });

  it("선생님 계정은 볼 수만 있다", async () => {
    await setClaims(db, TEACHER);
    expect((await db.query("select * from staff_allowlist")).rows).toHaveLength(5);
    await expectRejected(
      db,
      "select add_staff('x@example.com', '침입', 'admin')",
      /row-level security/,
    );
    await expectRejected(db, "select remove_staff('preview@example.com')", /stale_data/);
    await expectRejected(db, "update staff_allowlist set role = 'admin'", /permission denied/);
  });
});

describe("출력 설정", () => {
  it("저장하고, 먼저 바뀐 내용은 덮어쓰지 않는다", async () => {
    await db.query(
      `select save_output_settings('{"schoolName": "가상학원"}', updated_at) from settings where key = 'output'`,
    );
    await expectRejected(db, "select save_output_settings('{}', '2020-01-01')", /stale_data/);
  });

  it("이미지는 PNG와 JPEG만 받고, 지울 수 있다", async () => {
    await expectRejected(
      db,
      "select save_output_image('logo', 'data:image/svg+xml;base64,AAAA')",
      /check constraint/,
    );
    await db.query("select save_output_image('logo', 'data:image/png;base64,AAAA')");
    await db.query("select save_output_image('logo', null)");
    expect((await db.query("select * from output_images")).rows).toEqual([]);
  });
});

it("미승인 계정과 로그아웃 상태에서는 새 표를 볼 수 없다", async () => {
  const tables = [
    "teachers",
    "teacher_list",
    "class_teacher_history",
    "class_teacher_changes",
    "output_images",
    "staff_allowlist",
  ];
  await setClaims(db, "00000000-0000-4000-8000-000000000009");
  for (const table of tables) {
    expect((await db.query(`select * from ${table}`)).rows, table).toEqual([]);
  }
  await expectRejected(
    db,
    "select save_teacher(null, '침입', null, 'teacher', true, null)",
    /row-level security/,
  );
  await db.exec("set local role anon");
  for (const table of tables)
    await expectRejected(db, `select * from ${table}`, /permission denied/);
});

it("기존 담당 계정은 선생님으로 옮겨지고 반의 담당이 유지된다", async () => {
  await db.exec("rollback");
  const old = await createDatabase("20261222040000");
  await old.exec(`
    insert into staff_allowlist (email, name) values ('old@example.com', '기존 담당');
    insert into auth.users (email) values ('old@example.com');
    insert into classes (kind, name, teacher_id) select 'grammar', 'A', id from profiles;
  `);
  await runFile(old, "migrations/20261222040000_teachers_and_settings.sql");
  const { rows } = await old.query("select name, teacher_name from class_list");
  expect(rows).toEqual([{ name: "A", teacher_name: "기존 담당" }]);
  await old.close();
  await db.exec("begin");
}, 30_000);
