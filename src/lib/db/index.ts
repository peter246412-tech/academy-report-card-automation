import "server-only";
import { isPreview } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { DbError, type Db } from "./types";

/** id 열이 없는 표의 정렬 기준. */
const KEY_COLUMNS: Record<string, string> = { settings: "key", staff_allowlist: "email" };

/** 표와 목록은 list로 읽고, 저장은 DB 함수를 call로 부른다. 권한은 DB의 RLS가 확인한다. */
export async function getDb(): Promise<Db> {
  if (process.env.NODE_ENV === "development" && isPreview) {
    return (await import("./preview")).getPreviewDb();
  }

  const supabase = await createClient();
  return {
    async list<T>(source: string, filter: Record<string, string> = {}) {
      // Data API는 한 번에 최대 1000줄만 준다. 빠지는 줄이 없도록 나눠서 끝까지 읽는다.
      const rows: T[] = [];
      for (;;) {
        const { data, error, count } = await supabase
          .from(source)
          .select("*", { count: "exact" })
          .match(filter)
          .order(KEY_COLUMNS[source] ?? "id")
          .range(rows.length, rows.length + 999);
        if (error) throw new DbError(error.message);
        rows.push(...(data as T[]));
        if (data.length === 0 || rows.length >= (count ?? 0)) return rows;
      }
    },
    async call<T>(fn: string, args: Record<string, unknown>) {
      const { data, error } = await supabase.rpc(fn, args);
      if (error) throw new DbError(error.message);
      return data as T;
    },
  };
}
