import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { getPreviewUser } from "@/lib/preview-user";
import { DbError, type Db } from "./types";

// Supabase 연결 전 개발 서버에서 쓰는 메모리 DB. 실제 migration과 RLS를 그대로 실행한다.
// 개발 서버를 끄면 내용이 사라진다.

const store = globalThis as { previewPg?: Promise<PGlite> };

async function start(): Promise<PGlite> {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = new PGlite();
  const root = path.join(process.cwd(), "supabase");
  const migrations = (await readdir(path.join(root, "migrations"))).sort();
  for (const file of [
    "preview/stub.sql",
    ...migrations.map((name) => `migrations/${name}`),
    "seed.sql",
    "preview/seed.sql",
  ]) {
    await pg.exec(await readFile(path.join(root, file), "utf8"));
  }
  return pg;
}

async function runAsStaff<T>(sql: string, params: unknown[]): Promise<T[]> {
  const pg = await (store.previewPg ??= start());
  const claims = JSON.stringify({ sub: (await getPreviewUser()).id });
  try {
    return await pg.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [claims]);
      await tx.exec("set local role authenticated");
      return (await tx.query<T>(sql, params)).rows;
    });
  } catch (error) {
    throw new DbError(error instanceof Error ? error.message : String(error));
  }
}

export function getPreviewDb(): Db {
  return {
    async list<T>(source: string, filter: Record<string, string> = {}) {
      const columns = Object.keys(filter);
      const where = columns.map((column, i) => `t."${column}" = $${i + 1}`).join(" and ");
      const rows = await runAsStaff<{ row: T }>(
        `select to_jsonb(t) as row from public."${source}" t${where && ` where ${where}`}`,
        Object.values(filter),
      );
      return rows.map(({ row }) => row);
    },
    async call<T>(fn: string, args: Record<string, unknown>) {
      const names = Object.keys(args).map((name, i) => `"${name}" => $${i + 1}`);
      const rows = await runAsStaff<{ result: T }>(
        `select public."${fn}"(${names.join(", ")}) as result`,
        Object.values(args),
      );
      return rows[0].result;
    },
  };
}
