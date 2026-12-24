import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, expectRejected, runFile, setClaims } from "./database";

const STAFF = "00000000-0000-4000-8000-000000000000";
const TABLES = [
  "levels",
  "settings",
  "classes",
  "students",
  "class_enrollments",
  "class_list",
  "student_list",
  "enrollment_history",
];

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
  await runFile(db, "preview/seed.sql");
}, 30_000);
afterAll(() => db.close());

// 화면과 똑같이 로그인한 직원 권한으로 실행한다.
beforeEach(async () => {
  await db.exec("begin");
  await setClaims(db, STAFF);
  await db.exec("set local role authenticated");
});
afterEach(async () => {
  await db.exec("rollback");
});

const classId = async (name: string) =>
  (await db.query<{ id: string }>("select id from classes where name = $1", [name])).rows[0].id;

async function register(name: string, regular: string | null, start = "2026-09-01") {
  const { rows } = await db.query<{ id: string }>(
    "select register_student($1, 3, $2, $3, null) as id",
    [name, start, regular && (await classId(regular))],
  );
  return rows[0].id;
}

const ASSIGN = "select assign_class($1, 'regular', $2, $3, $4)";

async function history(studentId: string) {
  const { rows } = await db.query<{ row: string }>(
    `select class_name || ' ' || start_date || '~' || coalesce(end_date::text, '') as row
     from enrollment_history where student_id = $1 order by start_date, end_date`,
    [studentId],
  );
  return rows.map(({ row }) => row);
}

describe("반 배정", () => {
  it("반을 옮기면 이전 반의 이력이 남는다", async () => {
    const student = await register("가상학생", "Beginner1");
    const [from, to] = [await classId("Beginner1"), await classId("Beginner2")];
    await db.query(ASSIGN, [student, to, from, "2026-10-05"]);
    expect(await history(student)).toEqual([
      "Beginner1 2026-09-01~2026-10-05",
      "Beginner2 2026-10-05~",
    ]);
  });

  it("다른 사람이 먼저 옮겼으면 덮어쓰지 않는다", async () => {
    const student = await register("가상학생", "Beginner1");
    const [seen, to] = [await classId("Starter1"), await classId("Beginner2")];
    await expectRejected(db, ASSIGN, /stale_data/, [student, to, seen, "2026-10-05"]);
  });

  it("같은 날 고치면 잘못 배정한 이력을 남기지 않는다", async () => {
    const student = await register("가상학생", "Beginner1");
    const [from, to] = [await classId("Beginner1"), await classId("Beginner2")];
    await db.query(ASSIGN, [student, to, from, "2026-09-01"]);
    expect(await history(student)).toEqual(["Beginner2 2026-09-01~"]);
  });

  it("앞뒤가 맞지 않는 날짜를 막는다", async () => {
    const student = await register("가상학생", "Beginner1");
    const [from, to] = [await classId("Beginner1"), await classId("Beginner2")];
    await expectRejected(db, ASSIGN, /date_before_current/, [student, to, from, "2026-08-31"]);
    await expectRejected(db, ASSIGN, /future_date/, [student, to, from, "2999-01-01"]);

    await db.query(ASSIGN, [student, null, from, "2026-10-05"]);
    await expectRejected(db, ASSIGN, /date_overlaps_history/, [student, to, null, "2026-10-01"]);
    await db.query(ASSIGN, [student, to, null, "2026-10-05"]);
  });

  it("정규반 자리에 Grammar반을 넣거나 같은 종류를 두 개 배정할 수 없다", async () => {
    const student = await register("가상학생", null);
    await expectRejected(db, ASSIGN, /foreign key/, [
      student,
      await classId("A"),
      null,
      "2026-10-05",
    ]);
    const other = await register("다른학생", "Beginner1");
    await expectRejected(
      db,
      "insert into class_enrollments (student_id, class_id, class_kind, start_date) values ($1, $2, 'regular', '2026-10-05')",
      /one_current_per_kind/,
      [other, await classId("Beginner2")],
    );
  });
});

describe("재원 상태", () => {
  const SET = "select set_student_status($1, $2, $3, $4)";

  it("휴원은 반을 유지하고, 퇴원은 모든 반 배정을 끝낸다", async () => {
    const student = await register("가상학생", "Beginner1");
    await db.query(SET, [student, "paused", "enrolled", "2026-10-01"]);
    expect(await history(student)).toEqual(["Beginner1 2026-09-01~"]);

    await db.query(SET, [student, "withdrawn", "paused", "2026-11-01"]);
    expect(await history(student)).toEqual(["Beginner1 2026-09-01~2026-11-01"]);
    await expectRejected(db, ASSIGN, /student_withdrawn/, [
      student,
      await classId("Beginner1"),
      null,
      "2026-11-02",
    ]);

    await db.query(SET, [student, "enrolled", "withdrawn", "2026-11-02"]);
    const { rows } = await db.query(
      "select status, paused_at, withdrawn_at, regular_class_id from student_list where id = $1",
      [student],
    );
    expect(rows).toEqual([
      { status: "enrolled", paused_at: null, withdrawn_at: null, regular_class_id: null },
    ]);
  });

  it("반 인원은 재원생과 휴원생을 나눠 센다", async () => {
    const { rows } = await db.query(
      "select enrolled_count, paused_count from class_list where name = 'Beginner1'",
    );
    expect(rows).toEqual([{ enrolled_count: 1, paused_count: 1 }]);
  });
});

describe("여러 명 한꺼번에", () => {
  const ids = (list: string[]) => `{${list.join(",")}}`;

  it("고른 학생을 한 반으로 옮기고 이력을 남긴다. 이미 그 반이면 건너뛴다", async () => {
    const a = await register("옮길하나", "Beginner1");
    const b = await register("옮길둘", null);
    const c = await register("그대로", "Beginner2");
    const { rows } = await db.query("select move_students($1, $2) as moved", [
      ids([a, b, c]),
      await classId("Beginner2"),
    ]);
    expect(rows).toEqual([{ moved: 2 }]);
    expect((await history(a)).map((row) => row.split(" ")[0])).toEqual(["Beginner1", "Beginner2"]);
    expect(await history(c)).toEqual(["Beginner2 2026-09-01~"]);
    // 문법반을 고르면 문법반만 바뀐다.
    await db.query("select move_students($1, $2)", [ids([a]), await classId("A")]);
    expect((await history(a)).at(-1)).toMatch(/^(A|Beginner2) .*~$/);
    expect(await history(a)).toHaveLength(3);
  });

  it("퇴원을 되돌리면 상태와 반이 퇴원 전으로 돌아가고 이력도 남지 않는다", async () => {
    const a = await register("되돌릴하나", "Beginner1");
    const b = await register("되돌릴둘", "Beginner2");
    await db.query("select assign_class($1, 'grammar', $2, null, private.today())", [
      a,
      await classId("A"),
    ]);
    await db.query("select set_student_status($1, 'paused', 'enrolled', '2026-10-01')", [b]);
    const read = async () =>
      (
        await db.query(
          `select status, paused_at::text, withdrawn_at::text, regular_class_name, grammar_class_name
           from student_list where id = any ($1) order by name`,
          [ids([a, b])],
        )
      ).rows;
    const before = [await read(), await history(a), await history(b)];

    const { rows } = await db.query<{ undo: unknown }>("select withdraw_students($1) as undo", [
      ids([a, b]),
    ]);
    expect(await read()).toMatchObject([
      { status: "withdrawn", regular_class_name: null },
      { status: "withdrawn", regular_class_name: null, grammar_class_name: null },
    ]);
    await db.query("select undo_withdraw($1)", [JSON.stringify(rows[0].undo)]);
    expect([await read(), await history(a), await history(b)]).toEqual(before);
    // 이미 되돌렸거나 복귀한 학생은 다시 되돌리지 않는다.
    await expectRejected(db, "select undo_withdraw($1)", /stale_data/, [
      JSON.stringify(rows[0].undo),
    ]);
  });
});

describe("반", () => {
  const CREATE = "select save_class(null, 'regular', $1, $2, null, null, null, null, null, null, 20, 4, 'basic', 'ko', null)";

  it("표기만 다른 이름과 레벨 없는 정규반을 막는다", async () => {
    const { rows } = await db.query<{ id: string }>("select id from levels where name = 'Beginner'");
    await expectRejected(db, CREATE, /classes_active_name_key/, ["beginner 1", rows[0].id]);
    await expectRejected(db, CREATE, /classes_regular_needs_level/, ["새 반", null]);
  });

  it("학생이 있으면 폐강할 수 없고, 폐강한 반에는 배정할 수 없다", async () => {
    await expectRejected(db, "select set_class_active($1, false)", /class_has_students/, [
      await classId("Beginner1"),
    ]);
    const { rows } = await db.query<{ id: string }>("select id from levels where name = 'Inter'");
    await db.query(CREATE, ["Inter9", rows[0].id]);
    await db.query("select set_class_active($1, false)", [await classId("Inter9")]);
    const student = await register("가상학생", null);
    await expectRejected(db, ASSIGN, /class_not_active/, [
      student,
      await classId("Inter9"),
      null,
      "2026-10-05",
    ]);
  });

  it("화면을 연 뒤 바뀐 반 정보를 덮어쓰지 않는다", async () => {
    await expectRejected(
      db,
      "select save_class($1, 'grammar', 'A', null, null, null, null, null, null, null, 20, 4, 'basic', 'ko', '2020-01-01')",
      /stale_data/,
      [await classId("A")],
    );
  });
});

it("시험지 기본값은 반마다 정하고, 서술형이 문항 수보다 많으면 막는다", async () => {
  const save = `select save_class(id, kind, name, level_id, days, time_slot, teacher_id, null, null,
    null, $1, $2, 'hard', 'mixed', updated_at) from classes where name = 'A'`;
  await db.query(save, [25, 5]);
  const { rows } = await db.query(
    `select test_question_count, test_written_count, test_difficulty, test_language
     from class_list where name = 'A'`,
  );
  expect(rows).toEqual([
    {
      test_question_count: 25,
      test_written_count: 5,
      test_difficulty: "hard",
      test_language: "mixed",
    },
  ]);
  await expectRejected(db, save, /classes_test_written_count/, [15, 16]);
  await expectRejected(db, save, /check constraint/, [18, 3]);
});

it("명단은 한 명이라도 실패하면 아무도 등록하지 않는다", async () => {
  const good = await classId("Beginner1");
  const missing = "00000000-0000-4000-8000-00000000dead";
  await expectRejected(db, "select register_students($1, '2026-10-05')", /class_not_active/, [
    [
      { name: "명단하나", class_id: good },
      { name: "명단둘", class_id: missing },
    ],
  ]);
  const { rows } = await db.query("select 1 from students where name like '명단%'");
  expect(rows).toEqual([]);
});

describe("접근 권한", () => {
  it("미승인 계정은 읽거나 등록할 수 없다", async () => {
    await setClaims(db, "00000000-0000-4000-8000-000000000009");
    for (const table of TABLES) {
      const { rows } = await db.query(`select * from ${table}`);
      expect(rows, table).toEqual([]);
    }
    await expectRejected(
      db,
      "select register_student('침입', null, '2026-10-05', null, null)",
      /row-level security/,
    );
  });

  it("로그인하지 않으면 표와 함수를 쓸 수 없다", async () => {
    await db.exec("set local role anon");
    for (const table of TABLES) {
      await expectRejected(db, `select * from ${table}`, /permission denied/);
    }
    await expectRejected(
      db,
      "select register_student('침입', null, '2026-10-05', null, null)",
      /permission denied/,
    );
  });

  it("직원도 학생과 반을 지울 수 없다", async () => {
    for (const table of ["students", "classes", "class_enrollments"]) {
      await expectRejected(db, `delete from ${table}`, /permission denied/);
    }
  });
});
