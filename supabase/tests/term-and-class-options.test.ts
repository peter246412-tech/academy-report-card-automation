import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, expectRejected, runFile, setClaims } from "./database";

const ADMIN = "00000000-0000-4000-8000-000000000000";
const TEACHER = "00000000-0000-4000-8000-000000000007";
const STRANGER = "00000000-0000-4000-8000-000000000008";
const OPEN = "select open_term(2027, 1, '2027-04-01', '2027-06-30')";
const LOCK = "select lock_term(id) from terms where quarter = 2";
const UNLOCK = "select unlock_term(id, '점수 정정') from terms where quarter = 1";

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
  await runFile(db, "preview/seed.sql");
  await db.exec(`
    insert into staff_allowlist (email, name) values ('teacher@example.com', '가상 선생님');
    insert into auth.users (id, email)
    values ('${TEACHER}', 'teacher@example.com'), ('${STRANGER}', 'stranger@example.com');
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

const statuses = async () =>
  (
    await db.query<{ term: string; status: string }>(
      "select year || '-' || quarter as term, status from terms order by year, quarter",
    )
  ).rows.map((row) => `${row.term} ${row.status}`);

describe("1년을 4개 분기로 나누던 자료", () => {
  const MIGRATION = "20261227000000_two_terms_a_year.sql";
  async function oldDatabase(examQuarter: number) {
    const old = await createDatabase(MIGRATION);
    await old.exec(`
      alter table terms disable trigger terms_protect_locked;
      delete from terms;
      alter table terms enable trigger terms_protect_locked;
      insert into terms (year, quarter, start_date, end_date, status) values
        (2026, 2, '2026-04-01', '2026-06-30', 'locked'),
        (2026, 3, '2026-07-01', '2026-09-30', 'open'),
        (2026, 4, '2026-10-01', '2026-12-31', 'open');
      insert into exams (term_id, kind, report_title, output_month)
      select id, 'midterm', '가상 제목', '2026-12-01' from terms where quarter = ${examQuarter};
      update terms set status = 'locked' where quarter = 3;
    `);
    return old;
  }
  const read = async (old: PGlite) =>
    (
      await old.query(`
        select t.quarter, t.start_date::text as start, t.status, e.report_title as title,
          e.output_month::text as month
        from terms t left join exams e on e.term_id = t.id order by t.start_date`)
    ).rows;

  it("2·4분기는 1·2분기가 되고, 빈 3분기는 없어지고, 출력월은 시험 달이 된다", async () => {
    const old = await oldDatabase(4);
    await runFile(old, `migrations/${MIGRATION}`);
    expect(await read(old)).toEqual([
      { quarter: 1, start: "2026-04-01", status: "locked", title: null, month: null },
      {
        quarter: 2,
        start: "2026-10-01",
        status: "open",
        title: "가상 제목",
        month: "2026-10-01",
      },
    ]);
    // 잠긴 분기 보호는 다시 켜져 있다.
    await expect(old.query("delete from terms where quarter = 1")).rejects.toThrow(/term_locked/);
    await old.close();
  }, 30_000);

  it("3분기에 기록이 있으면 지우지 않고 멈춘다", async () => {
    const old = await oldDatabase(3);
    await expect(runFile(old, `migrations/${MIGRATION}`)).rejects.toThrow(/old_term_has_records/);
    expect(await read(old)).toHaveLength(3);
    await old.close();
  }, 30_000);
});

it("분기 기간을 반년으로 늘리고, 잠긴 분기와 출력월은 그대로 둔다", async () => {
  const MIGRATION = "20261229000000_half_year_terms.sql";
  const old = await createDatabase(MIGRATION);
  await old.exec(`
    alter table terms disable trigger terms_protect_locked;
    update terms set start_date = case when quarter = 1 then date '2026-04-01' else '2026-10-01' end;
    alter table terms enable trigger terms_protect_locked;
    insert into exams (term_id, kind, report_title, output_month)
    select id, 'final', '가상 제목', '2026-12-01' from terms where quarter = 2;
  `);
  await runFile(old, `migrations/${MIGRATION}`);
  const { rows } = await old.query(`
    select quarter, start_date::text as start, end_date::text as end, status,
      (select e.output_month::text from exams e where e.term_id = t.id) as month
    from terms t order by quarter`);
  expect(rows).toEqual([
    { quarter: 1, start: "2026-01-01", end: "2026-06-30", status: "locked", month: null },
    { quarter: 2, start: "2026-07-01", end: "2026-12-31", status: "open", month: "2026-12-01" },
  ]);
  await expect(old.query("delete from terms where quarter = 1")).rejects.toThrow(/term_locked/);
  await old.close();
}, 30_000);

describe("분기 열기와 잠금", () => {
  it("분기는 1분기와 2분기만 열 수 있다", async () => {
    await expectRejected(
      db,
      "select open_term(2027, 3, '2027-07-01', '2027-09-30')",
      /check constraint/,
    );
  });

  it("새 분기를 열면 열려 있던 분기가 잠긴다", async () => {
    await db.query(OPEN);
    expect(await statuses()).toEqual(["2026-1 locked", "2026-2 locked", "2027-1 open"]);
  });

  it("이미 있거나 지난 분기는 새로 열 수 없고, 기존 분기도 그대로다", async () => {
    for (const quarter of [1, 2]) {
      await expectRejected(
        db,
        `select open_term(2026, ${quarter}, '2026-10-01', '2026-12-31')`,
        /term_not_newest/,
      );
    }
    await expectRejected(
      db,
      "select open_term(2027, 1, '2027-06-30', '2027-04-01')",
      /check constraint/,
    );
    expect(await statuses()).toEqual(["2026-1 locked", "2026-2 open"]);
  });

  it("잠금을 풀려면 사유가 필요하고, 푼 사람과 함께 남는다", async () => {
    await db.query(LOCK);
    await expectRejected(db, LOCK, /stale_data/);
    await expectRejected(
      db,
      "select unlock_term(id, ' ') from terms where quarter = 1",
      /unlock_reason_required/,
    );
    await db.query(UNLOCK);
    const { rows } = await db.query(
      "select status, unlock_reason, unlocked_by from terms where quarter = 1",
    );
    expect(rows).toEqual([{ status: "open", unlock_reason: "점수 정정", unlocked_by: ADMIN }]);
  });

  it.each([
    ["선생님", TEACHER],
    ["미승인", STRANGER],
  ])("%s 계정은 분기를 열거나 잠그거나 풀 수 없다", async (_, uid) => {
    await setClaims(db, uid);
    await expectRejected(db, OPEN, /admin_only/);
    await expectRejected(db, `select lock_term('${ADMIN}')`, /admin_only/);
    await expectRejected(db, `select unlock_term('${ADMIN}', '사유')`, /admin_only/);
  });
});

describe("요일·시간 선택지", () => {
  const save = (expectedDays: string) =>
    `select save_class_options('["월수금"]', '["4:00-5:30"]', '${expectedDays}',
       (select value from settings where key = 'class_time_slots'))`;

  it("바꿀 수 있고, 먼저 바뀐 내용은 덮어쓰지 않는다", async () => {
    await db.query(save('["월수", "화목", "금"]'));
    await expectRejected(db, save('["월수", "화목", "금"]'), /stale_data/);
    const { rows } = await db.query(
      "select value from settings where key like 'class_%' order by key",
    );
    expect(rows).toEqual([{ value: ["월수금"] }, { value: ["4:00-5:30"] }]);
  });

  it("원장이 아니면 바꿀 수 없다", async () => {
    for (const uid of [TEACHER, STRANGER]) {
      await setClaims(db, uid);
      await expectRejected(db, save('["월수", "화목", "금"]'), /stale_data/);
    }
  });
});
