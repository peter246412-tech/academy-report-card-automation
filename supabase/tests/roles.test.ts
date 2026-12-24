import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, expectRejected, runFile, setClaims } from "./database";

// 미리보기 데이터에 역할마다 계정이 하나씩 있다.
const USERS = {
  admin: "00000000-0000-4000-8000-000000000000",
  teacher: "00000000-0000-4000-8000-0000000000a1",
  desk: "00000000-0000-4000-8000-0000000000a2",
  assistant: "00000000-0000-4000-8000-0000000000a3",
  waiting: "00000000-0000-4000-8000-0000000000a4",
};
type Role = keyof typeof USERS;
const ROLES = Object.keys(USERS) as Role[];

let db: PGlite;
const rows = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
  (await db.query<T>(sql, params)).rows;
const value = async <T>(sql: string, params: unknown[] = []) =>
  Object.values((await rows(sql, params))[0])[0] as T;
const as = (role: Role) => setClaims(db, USERS[role]);
const allowed = async (sql: string, params: unknown[] = []) => {
  await db.exec("savepoint attempt");
  try {
    const { rows } = await db.query<Record<string, unknown>>(sql, params);
    // 보이는 줄이 없으면 아무 일도 하지 않은 것이고, 충돌 목록이 있으면 저장하지 않은 것이다.
    const [conflicts] = Object.values(rows[0] ?? {});
    return rows.length > 0 && !(Array.isArray(conflicts) && conflicts.length > 0);
  } catch {
    return false;
  } finally {
    await db.exec("rollback to attempt");
  }
};
/** 할 수 있는 역할만 골라낸다. */
async function whoCan(sql: string, params: unknown[] = []) {
  const found: Role[] = [];
  for (const role of ROLES) {
    await as(role);
    if (await allowed(sql, params)) found.push(role);
  }
  await as("admin");
  return found;
}

let ids: Record<"student" | "regular" | "other" | "exam" | "card", string>;

beforeAll(async () => {
  db = await createDatabase();
  await runFile(db, "preview/seed.sql");
}, 30_000);
afterAll(() => db.close());
beforeEach(async () => {
  await db.exec("begin");
  await as("admin");
  await db.exec("set local role authenticated");
  const regular = await value<string>("select id from classes where name = 'Beginner1'");
  const student = await value<string>("select id from students where name = '박샘플'");
  const exam = await value<string>("select id from exams");
  await db.query("select start_exam_class($1, $2, '{writing}')", [exam, regular]);
  ids = {
    regular,
    student,
    exam,
    other: await value("select id from classes where name = 'Beginner2'"),
    card: await value("select id from report_cards where student_id = $1", [student]),
  };
});
afterEach(async () => {
  await db.exec("rollback");
});

const cell = (field: string, text: string, expected: string | null = null) =>
  JSON.stringify([{ card_id: ids.card, field, value: text, expected }]);
const SAVE = "select save_report_cells($1)";

describe("역할별 권한", () => {
  it("학생 정보와 반 배정은 원장과 데스크실장만 고친다", async () => {
    const who = ["admin", "desk"];
    expect(await whoCan("select register_student('새학생', 1, '2026-10-01', $1, null)", [ids.regular])).toEqual(who);
    expect(
      await whoCan("select assign_class($1, 'regular', $2, $3, private.today())", [
        ids.student,
        ids.other,
        ids.regular,
      ]),
    ).toEqual(who);
    expect(
      await whoCan("select set_student_status($1, 'paused', 'enrolled', private.today())", [ids.student]),
    ).toEqual(who);
    expect(
      await whoCan("select save_student(id, '바꾼이름', 3, enrolled_at, updated_at) from students where id = $1", [
        ids.student,
      ]),
    ).toEqual(who);
  });

  it("점수는 조교도 넣지만 평가·코멘트·교재는 원장과 선생님만 고친다", async () => {
    expect(await whoCan(SAVE, [cell("score.writing", "80")])).toEqual(["admin", "teacher", "assistant"]);
    for (const [field, text, expected] of [
      ["comment.writing", "코멘트", null],
      ["rating_homework", "Good", null],
      ["vocab_book", "다른 책", "가상 단어 2"],
    ] as const) {
      expect(await whoCan(SAVE, [cell(field, text, expected)]), field).toEqual(["admin", "teacher"]);
    }
  });

  it("시험 만들기, 응시 학생, 시상 확정은 원장과 선생님만 한다", async () => {
    const who = ["admin", "teacher"];
    expect(
      await whoCan(
        "select save_exam(null, id, 'final', '가상', '', '2026-12-01', null) from terms where quarter = 4",
      ),
    ).toEqual(who);
    expect(await whoCan("select start_exam_class($1, $2, '{writing}')", [ids.exam, ids.other])).toEqual(who);
    expect(await whoCan("select remove_report_card($1)", [ids.card])).toEqual(who);
    await db.query(SAVE, [cell("score.writing", "80")]);
    const confirm = `select confirm_award($1, $2, 'total', 1, award_preview($1, $2, 'total') -> 'ranking')`;
    expect(await whoCan(confirm, [ids.exam, ids.regular])).toEqual(who);
    await db.query(confirm, [ids.exam, ids.regular]);
    expect(await whoCan("select cancel_award($1)", [await value("select id from award_results")])).toEqual(who);
  });

  it("선생님은 이미 있는 학생의 성적만 가져온다. 새 학생이 있는 파일은 원장만 가져온다", async () => {
    const run = "select import_report_cards($1, '[]', '[]', $2, '2026-10-01', false)";
    const row = (student_id: string | null) =>
      JSON.stringify([
        {
          student_id,
          name: "박샘플",
          class_name: "Beginner1",
          subjects: { writing: { score: "70", comment: null } },
        },
      ]);
    expect(await whoCan(run, [ids.exam, row(ids.student)])).toEqual(["admin", "teacher"]);
    expect(await whoCan(run, [ids.exam, row(null)])).toEqual(["admin"]);
  });

  it("반, 선생님 목록, 출력 설정, 분기, 직원 계정은 원장만 바꾼다", async () => {
    for (const sql of [
      "select save_class(null, 'grammar', '새반', null, null, null, null, null, null, null, null)",
      "select save_teacher(null, '새선생', null, true, null)",
      `select set_class_teacher('${ids.regular}', null, (select teacher_id from classes where id = '${ids.regular}'))`,
      "select save_output_settings('{}', updated_at) from settings where key = 'output'",
      "select save_output_image('logo', 'data:image/png;base64,AAAA')",
      "select lock_term(id) from terms where status = 'open'",
      "select add_staff('new@example.com', '새직원', 'teacher')",
      "select remove_staff('desk-preview@example.com')",
      "select set_staff_role('desk-preview@example.com', 'teacher', 'desk')",
      `select approve_staff('${USERS.waiting}', '새직원', 'admin')`,
      `select decline_staff('${USERS.waiting}')`,
    ]) {
      expect(await whoCan(sql), sql).toEqual(["admin"]);
    }
  });

  it("승인된 직원은 역할과 관계없이 같은 자료를 본다", async () => {
    for (const role of ROLES) {
      await as(role);
      const seen = await value<number>(
        "select (select count(*) from students)::int + (select count(*) from report_card_list)::int",
      );
      expect(seen > 0, role).toBe(role !== "waiting");
    }
  });
});

describe("승인 대기", () => {
  it("처음 로그인한 계정은 자기 요청만 보고, 원장이 역할을 정해 승인하면 들어온다", async () => {
    await as("waiting");
    expect(await rows("select email, name from staff_requests")).toEqual([
      { email: "waiting-preview@example.com", name: "가상대기" },
    ]);
    expect(await rows("select 1 from profiles")).toEqual([]);
    await as("teacher");
    expect(await rows("select 1 from staff_requests")).toEqual([]);

    await as("admin");
    await db.query("select approve_staff($1, '새조교', 'assistant')", [USERS.waiting]);
    expect(await rows("select 1 from staff_requests")).toEqual([]);
    await as("waiting");
    expect(await rows("select name, role from profiles where id = $1", [USERS.waiting])).toEqual([
      { name: "새조교", role: "assistant" },
    ]);
  });

  it("거절하면 목록에서 빠지고, 다시 요청할 수 있다. 승인된 직원은 요청이 생기지 않는다", async () => {
    await db.query("select decline_staff($1)", [USERS.waiting]);
    expect(await rows("select 1 from staff_requests")).toEqual([]);
    for (const role of ["waiting", "teacher"] as const) {
      await as(role);
      await db.query("select request_approval()");
    }
    await as("admin");
    expect(await rows("select id from staff_requests")).toEqual([{ id: USERS.waiting }]);
  });

  it("허용 이메일에 직접 넣어도 대기 목록에서 빠진다", async () => {
    await db.query("select add_staff('waiting-preview@example.com', '가상대기', 'teacher')");
    expect(await rows("select 1 from staff_requests")).toEqual([]);
  });

  it("역할을 바꾸면 바로 적용되고, 마지막 원장은 바꿀 수 없다", async () => {
    await db.query("select set_staff_role('desk-preview@example.com', 'assistant', 'desk')");
    expect(await value("select role from profiles where id = $1", [USERS.desk])).toBe("assistant");
    await expectRejected(
      db,
      "select set_staff_role('desk-preview@example.com', 'admin', 'desk')",
      /stale_data/,
    );
    await expectRejected(
      db,
      "select set_staff_role('preview@example.com', 'teacher', 'admin')",
      /last_admin/,
    );
  });
});

describe("학생 연락처", () => {
  const SAVE_CONTACT =
    "select save_student_contact($1, $2, $3, true, '가상초', '02-000-0000', '3', $4)";
  const guardians = JSON.stringify([
    { relation: "mother", phone: "010-0000-0001" },
    { relation: "other", phone: "010-0000-0002" },
  ]);
  const read = () =>
    rows<{ updated_at: string; guardians: unknown[]; phone: string | null }>(
      "select * from student_contact_list where id = $1",
      [ids.student],
    );

  it("원장과 데스크실장만 고치고, 승인된 직원은 모두 본다", async () => {
    const params = [ids.student, "010-0000-0000", guardians, null];
    expect(await whoCan(SAVE_CONTACT, params)).toEqual(["admin", "desk"]);
    await db.query(SAVE_CONTACT, params);
    const [saved] = await read();
    expect(saved.guardians).toEqual(JSON.parse(guardians));
    for (const role of ROLES) {
      await as(role);
      expect((await read()).length, role).toBe(role === "waiting" ? 0 : 1);
      expect((await rows("select 1 from student_guardians")).length, role).toBe(
        role === "waiting" ? 0 : 2,
      );
    }
    await as("teacher");
    expect(await rows("delete from student_guardians returning 1")).toEqual([]);
    await as("admin");
    expect(await whoCan(SAVE_CONTACT, [ids.student, null, "[]", saved.updated_at])).toEqual([
      "admin",
      "desk",
    ]);
  });

  it("다른 사람이 먼저 저장했으면 덮어쓰지 않고, 잘못된 번호는 막는다", async () => {
    await db.query(SAVE_CONTACT, [ids.student, null, guardians, null]);
    await expectRejected(db, SAVE_CONTACT, /stale_data/, [ids.student, null, "[]", null]);
    await expectRejected(db, SAVE_CONTACT, /stale_data/, [ids.student, null, "[]", "2020-01-01"]);
    const [{ updated_at }] = await read();
    await expectRejected(db, SAVE_CONTACT, /student_contacts_phone/, [
      ids.student,
      "전화없음",
      "[]",
      updated_at,
    ]);
    expect((await read())[0].guardians).toHaveLength(2);
  });
});
