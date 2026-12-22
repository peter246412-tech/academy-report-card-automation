import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from "vitest";

// Docker 없이 migration을 실제 Postgres 엔진(PGlite)에서 실행한다.
// Supabase가 미리 만들어 두는 role과 auth schema는 필요한 만큼만 흉내 낸다.
// 실제 프로젝트처럼 새 표에 API 권한을 자동으로 주지 않으므로, migration의 GRANT만으로 동작해야 한다.
const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role supabase_auth_admin nologin;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
  grant usage on schema auth to authenticated, anon, supabase_auth_admin;
  grant insert on auth.users to supabase_auth_admin;
`;

let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const migrations = new URL("../migrations/", import.meta.url);
  for (const file of readdirSync(migrations).sort()) {
    await db.exec(readFileSync(new URL(file, migrations), "utf8"));
  }
  await db.exec(readFileSync(new URL("../seed.sql", import.meta.url), "utf8"));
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

async function setClaims(uid: string) {
  await db.query("select set_config('request.jwt.claims', $1, true)", [
    uid ? JSON.stringify({ sub: uid }) : "",
  ]);
}

async function countAs(role: "anon" | "authenticated", uid: string, table: string) {
  await setClaims(uid);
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

  it("직원도 승인 목록을 읽거나 분기를 직접 고칠 수 없다", async () => {
    await approve("teacher@example.com");
    const id = await signUp("teacher@example.com");
    await setClaims(id);
    await db.exec("set local role authenticated");
    await expectRejected("select * from staff_allowlist", /permission denied/);
    await expectRejected("update terms set status = 'open'", /permission denied/);
  });
});

async function expectRejected(sql: string, message: RegExp) {
  await db.exec("savepoint attempt");
  await expect(db.exec(sql)).rejects.toThrow(message);
  await db.exec("rollback to attempt");
}

describe("잠긴 분기", () => {
  it("고치거나 지울 수 없고 잠금 해제만 된다", async () => {
    await expectRejected("update terms set end_date = '2026-09-29' where quarter = 3", /term_locked/);
    await expectRejected(
      "update terms set status = 'open', end_date = '2026-09-29' where quarter = 3",
      /term_locked/,
    );
    await expectRejected("delete from terms where quarter = 3", /term_locked/);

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

    await expectRejected(`insert into sample values (9, ${locked})`, /term_locked/);
    await expectRejected("update sample set memo = '수정' where id = 3", /term_locked/);
    await expectRejected("delete from sample where id = 3", /term_locked/);
    await expectRejected(`update sample set term_id = ${open} where id = 3`, /term_locked/);
    await expectRejected(`update sample set term_id = ${locked} where id = 4`, /term_locked/);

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
  await db.exec(readFileSync(new URL("../checks/access.sql", import.meta.url), "utf8"));
  const { rows } = await db.query(
    "select (select count(*)::int from auth.users) as users, (select count(*)::int from staff_allowlist) as staff, (select count(*)::int from terms) as terms",
  );
  expect(rows).toEqual([{ users: 0, staff: 0, terms: 2 }]);
  await db.exec("begin");
});
