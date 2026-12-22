import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect } from "vitest";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

/** Docker 없이 migration을 실제 Postgres 엔진(PGlite)에서 실행한다. before를 주면 그 migration 직전까지만 실행한다. */
export async function createDatabase(before = "9"): Promise<PGlite> {
  const db = new PGlite();
  // 실제 프로젝트처럼 새 표에 API 권한을 자동으로 주지 않으므로, migration의 GRANT만으로 동작해야 한다.
  await db.exec(read("preview/stub.sql"));
  for (const file of readdirSync(new URL("../migrations/", import.meta.url)).sort()) {
    if (file < before) await db.exec(read(`migrations/${file}`));
  }
  await db.exec(read("seed.sql"));
  return db;
}

export const runFile = (db: PGlite, file: string) => db.exec(read(file));

export async function setClaims(db: PGlite, uid: string) {
  await db.query("select set_config('request.jwt.claims', $1, true)", [
    uid ? JSON.stringify({ sub: uid }) : "",
  ]);
}

/** 트랜잭션을 깨뜨리지 않고 실패를 확인한다. */
export async function expectRejected(
  db: PGlite,
  sql: string,
  message: RegExp,
  params: unknown[] = [],
) {
  await db.exec("savepoint attempt");
  await expect(db.query(sql, params)).rejects.toThrow(message);
  await db.exec("rollback to attempt");
}
