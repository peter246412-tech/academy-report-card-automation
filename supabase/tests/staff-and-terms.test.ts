import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from "vitest";
import { createDatabase, expectRejected, runFile, setClaims } from "./database";

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
}, 30_000);

afterAll(() => db.close());

beforeEach(async () => {
  await db.exec("begin");
});
afterEach(async () => {
  await db.exec("rollback");
});

async function approve(email: string, role = "teacher") {
  await db.query("insert into staff_allowlist (email, name, role) values ($1, '가상 직원', $2)", [
    email,
    role,
  ]);
}

async function signUp(email: string) {
  await db.exec("set local role supabase_auth_admin");
  await db.query("insert into auth.users (email) values ($1)", [email]);
  await db.exec("reset role");
  const { rows } = await db.query<{ id: string }>("select id from auth.users where email = $1", [
    email,
  ]);
  return rows[0].id;
}

async function countAs(role: "anon" | "authenticated", uid: string, table: string) {
  await setClaims(db,uid);
  await db.exec(`set local role ${role}`);
  const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from ${table}`);
  await db.exec("reset role");
  return rows[0].n;
}

async function runHook(email: string, provider = "google") {
  await db.exec("set local role supabase_auth_admin");
  const { rows } = await db.query<{ result: { error?: { message: string } } }>(
    "select public.hook_allow_only_staff($1::jsonb) as result",
    [JSON.stringify({ user: { email, app_metadata: { provider } } })],
  );
  await db.exec("reset role");
  return rows[0].result;
}

it("public의 모든 표에 RLS가 켜져 있다", async () => {
  const { rows } = await db.query(
    "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity",
  );
  expect(rows).toEqual([]);
});

describe("가입 차단 hook", () => {
  it("승인된 구글 계정만 허용한다", async () => {
    await approve(" Teacher@Example.com ");
    expect(await runHook("teacher@example.com")).toEqual({});
    expect((await runHook("stranger@example.com")).error?.message).toBe("staff_not_approved");
    expect((await runHook("teacher@example.com", "email")).error?.message).toBe(
      "staff_not_approved",
    );
  });
});

describe("직원 승인과 데이터 접근", () => {
  it("승인된 직원은 분기를 볼 수 있다", async () => {
    await approve("teacher@example.com");
    const id = await signUp("teacher@example.com");
    expect(await countAs("authenticated", id, "terms")).toBe(2);
  });

  it("승인되지 않은 계정은 아무 데이터도 볼 수 없다", async () => {
    await approve("teacher@example.com");
    await signUp("teacher@example.com");
    const id = await signUp("stranger@example.com");
    expect(await countAs("authenticated", id, "terms")).toBe(0);
    expect(await countAs("authenticated", id, "profiles")).toBe(0);
  });

  it("승인 목록에서 지우면 접근이 막히고, 다시 추가하면 풀린다", async () => {
    await approve("teacher@example.com");
    const id = await signUp("teacher@example.com");
    await db.query("delete from staff_allowlist");
    expect(await countAs("authenticated", id, "terms")).toBe(0);
    expect(await countAs("authenticated", id, "profiles")).toBe(0);

    await approve("teacher@example.com", "admin");
    expect(await countAs("authenticated", id, "terms")).toBe(2);
    const { rows } = await db.query("select role, is_active from profiles where id = $1", [id]);
    expect(rows).toEqual([{ role: "admin", is_active: true }]);
  });

  it.each(["staff_allowlist", "profiles", "terms"])(
    "로그인하지 않으면 %s 표를 읽을 수 없다",
    async (table) => {
      await expect(countAs("anon", "", table)).rejects.toThrow(/permission denied/);
    },
  );

  it("직원도 승인 목록의 역할이나 분기를 직접 고칠 수 없다", async () => {
    await approve("teacher@example.com");
    const id = await signUp("teacher@example.com");
    await setClaims(db,id);
    await db.exec("set local role authenticated");
    await expectRejected(db, "update staff_allowlist set role = 'admin'", /permission denied/);
    await expectRejected(db, "update terms set status = 'open'", /permission denied/);
  });
});

describe("잠긴 분기", () => {
  it("고치거나 지울 수 없고 잠금 해제만 된다", async () => {
    await expectRejected(db, "update terms set end_date = '2026-09-29' where quarter = 3", /term_locked/);
    await expectRejected(
      db,
      "update terms set status = 'open', end_date = '2026-09-29' where quarter = 3",
      /term_locked/,
    );
    await expectRejected(db, "delete from terms where quarter = 3", /term_locked/);

    await db.exec("update terms set status = 'open' where quarter = 3");
    await db.exec("update terms set end_date = '2026-09-29' where quarter = 3");
  });

  it("공용 트리거를 붙인 표의 추가, 수정, 삭제, 분기 이동을 막는다", async () => {
    await db.exec(`
      create table sample (id int primary key, term_id uuid not null references terms (id), memo text);
      insert into sample select quarter, id, '원본' from terms;
      create trigger sample_reject_locked_term before insert or update or delete on sample
      for each row execute function private.reject_locked_term();
    `);
    const locked = "(select id from terms where quarter = 3)";
    const open = "(select id from terms where quarter = 4)";

    await expectRejected(db, `insert into sample values (9, ${locked})`, /term_locked/);
    await expectRejected(db, "update sample set memo = '수정' where id = 3", /term_locked/);
    await expectRejected(db, "delete from sample where id = 3", /term_locked/);
    await expectRejected(db, `update sample set term_id = ${open} where id = 3`, /term_locked/);
    await expectRejected(db, `update sample set term_id = ${locked} where id = 4`, /term_locked/);

    await db.exec(`insert into sample values (9, ${open})`);
    await db.exec("update sample set memo = '수정' where id = 4");
    await db.exec("delete from sample where id = 9");
    const { rows } = await db.query("select id, memo from sample order by id");
    expect(rows).toEqual([
      { id: 3, memo: "원본" },
      { id: 4, memo: "수정" },
    ]);
  });
});

it("원격 확인용 SQL(checks/access.sql)이 통과하고 아무것도 남기지 않는다", async () => {
  await db.exec("rollback");
  await runFile(db, "checks/access.sql");
  const { rows } = await db.query(
    `select (select count(*)::int from auth.users) as users,
      (select count(*)::int from staff_allowlist) as staff,
      (select count(*)::int from terms) as terms,
      (select count(*)::int from students) as students,
      (select count(*)::int from classes) as classes`,
  );
  expect(rows).toEqual([{ users: 0, staff: 0, terms: 2, students: 0, classes: 0 }]);
  await db.exec("begin");
});
