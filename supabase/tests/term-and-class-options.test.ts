import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, expectRejected, runFile, setClaims } from "./database";

const ADMIN = "00000000-0000-4000-8000-000000000000";
const TEACHER = "00000000-0000-4000-8000-000000000007";
const STRANGER = "00000000-0000-4000-8000-000000000008";
const OPEN = "select open_term(2027, 1, '2027-01-01', '2027-03-31')";
const LOCK = "select lock_term(id) from terms where quarter = 4";
const UNLOCK = "select unlock_term(id, '점수 정정') from terms where quarter = 3";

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

describe("분기 열기와 잠금", () => {
  it("새 분기를 열면 열려 있던 분기가 잠긴다", async () => {
    await db.query(OPEN);
    expect(await statuses()).toEqual(["2026-3 locked", "2026-4 locked", "2027-1 open"]);
  });

  it("이미 있거나 지난 분기는 새로 열 수 없고, 기존 분기도 그대로다", async () => {
    for (const quarter of [2, 4]) {
      await expectRejected(
        db,
        `select open_term(2026, ${quarter}, '2026-10-01', '2026-12-31')`,
        /term_not_newest/,
      );
    }
    await expectRejected(
      db,
      "select open_term(2027, 1, '2027-03-31', '2027-01-01')",
      /check constraint/,
    );
    expect(await statuses()).toEqual(["2026-3 locked", "2026-4 open"]);
  });

  it("잠금을 풀려면 사유가 필요하고, 푼 사람과 함께 남는다", async () => {
    await db.query(LOCK);
    await expectRejected(db, LOCK, /stale_data/);
    await expectRejected(
      db,
      "select unlock_term(id, ' ') from terms where quarter = 3",
      /unlock_reason_required/,
    );
    await db.query(UNLOCK);
    const { rows } = await db.query(
      "select status, unlock_reason, unlocked_by from terms where quarter = 3",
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
