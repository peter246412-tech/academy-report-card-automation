export interface Db {
  list<T>(source: string, filter?: Record<string, string>): Promise<T[]>;
  call<T = void>(fn: string, args: Record<string, unknown>): Promise<T>;
}

/** message에는 DB 함수가 돌려준 오류 코드(예: stale_data)가 들어 있다. */
export class DbError extends Error {}
