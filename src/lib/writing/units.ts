/** 문장 은행의 단원 이름. "1-1"부터 "6-4"까지 권과 번호로 적는다. */
const UNIT = /^(\d{1,2})-(\d{1,2})$/;

export const isUnit = (value: string) => UNIT.test(value);

/** 권, 번호 순. 원자료 파일의 순서와 같다. */
export function compareUnits(a: string, b: string): number {
  const [aBook, aNo] = a.split("-").map(Number);
  const [bBook, bNo] = b.split("-").map(Number);
  return aBook - bBook || aNo - bNo;
}

export const sortUnits = (units: Iterable<string>) => [...new Set(units)].sort(compareUnits);

/**
 * "1-1.2", "3-1,3-2", "4-6 / 5-1", "3-4,5,6"처럼 적은 범위를 단원으로 나눈다.
 * 쉼표 뒤에 권이 없으면 앞의 권을 잇는다. 정한 표기가 아니면 추측하지 않고 null을 돌려준다.
 */
export function parseRange(text: string): string[] | null {
  const parts = text
    .normalize("NFKC")
    .replace(/[‐-―]/g, "-")
    .trim()
    .split(/\s*[,./]\s*/);
  const units: string[] = [];
  let book: string | null = null;
  for (const part of parts) {
    const match = /^(?:(\d{1,2})\s?-\s?)?(\d{1,2})$/.exec(part);
    if (!match) return null;
    book = match[1] ?? book;
    if (!book) return null;
    units.push(`${Number(book)}-${Number(match[2])}`);
  }
  return units;
}

/** 시험지와 채점지에 적는 범위. ["3-1", "3-2", "4-1"] → "E3-1,2,4-1" */
export function rangeLabel(units: readonly string[]): string {
  let previous = "";
  const parts = units.map((unit) => {
    const [book, no] = unit.split("-");
    const same = book === previous;
    previous = book;
    return same ? no : unit;
  });
  return `E${parts.join(",")}`;
}

/** 출제할 수 없는 범위면 이유를 돌려준다. */
export function rangeProblem(text: string, bankUnits: readonly string[]): string | null {
  if (!text.trim()) return "시험 범위가 없습니다";
  const units = parseRange(text);
  if (!units) return "범위 표기를 이해할 수 없습니다";
  if (new Set(units).size < units.length) return "같은 단원이 두 번 적혀 있습니다";
  const unknown = units.filter((unit) => !bankUnits.includes(unit));
  if (unknown.length > 0) return `문장 은행에 ${unknown.join(", ")} 단원이 없습니다`;
  if (units.length > 4) return "단원은 4개까지 정할 수 있습니다";
  return null;
}
