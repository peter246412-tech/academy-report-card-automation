/** 교재 본문의 한 쪽. PDF는 파일의 쪽 번호, 붙여넣은 글은 나눈 순서다. */
export type BodyPage = { unit_no: number | null; unit_title: string | null; text: string };

const HEADINGS = ["unit", "chapter|ch\\.", "lesson", "section", "part"] as const;
const REVIEW = /^\W*review\s*\d+/im;

type Mark = number | "break" | null;

/**
 * 쪽마다 몇 번째 Unit(챕터)인지 찾는다. 표시를 읽지 못한 쪽은 앞뒤 Unit과 보통 길이로 채운다.
 * 차례, Review, 표지는 어느 Unit에도 넣지 않는다.
 */
export function findUnits(pages: readonly string[]): BodyPage[] {
  const heading = HEADINGS.map((word) => ({ word, count: countPages(pages, word) })).sort(
    (a, b) => b.count - a.count,
  )[0];
  const marks: Mark[] =
    heading.count < 2 ? pages.map(() => null) : pages.map((text) => markOf(text, heading.word));
  const units = fill(fixMisread(marks));
  const titles = new Map<number, string>();
  units.forEach((unit, index) => {
    const title = unit && !titles.has(unit) && titleOf(pages[index], heading.word, unit);
    if (unit && title) titles.set(unit, title);
  });
  return pages.map((text, index) => {
    const unit = units[index];
    return { unit_no: unit, unit_title: unit ? (titles.get(unit) ?? null) : null, text };
  });
}

const numbersIn = (text: string, word: string): number[] => [
  ...new Set(
    [...text.matchAll(new RegExp(`(?:^|[^a-z])(?:${word})\\s*[0oO]?(\\d{1,2})(?!\\d)`, "gim"))].map(
      (match) => Number(match[1]),
    ),
  ),
];
const countPages = (pages: readonly string[], word: string) =>
  pages.filter((text) => numbersIn(text, word).length > 0).length;

function markOf(text: string, word: string): Mark {
  const numbers = numbersIn(text, word).filter((number) => number > 0);
  // 번호가 셋 이상이면 차례다.
  if (REVIEW.test(text) || numbers.length > 2) return "break";
  return numbers.at(-1) ?? null;
}

/** 앞뒤 표시가 같은데 혼자 다른 번호는 잘못 읽은 것이다. */
function fixMisread(marks: Mark[]): Mark[] {
  const numbered = marks.flatMap((mark, index) => (typeof mark === "number" ? [index] : []));
  const fixed = [...marks];
  numbered.forEach((at, i) => {
    const before = fixed[numbered[i - 1]];
    if (before !== undefined && before === marks[numbered[i + 1]]) fixed[at] = before;
  });
  return fixed;
}

function fill(marks: Mark[]): (number | null)[] {
  const result: (number | null)[] = marks.map(() => null);
  for (const [start, end] of sections(marks)) {
    const length = usualLength(marks, start, end);
    let current: number | null = null;
    let size = 0;
    for (let at = start; at < end; at += 1) {
      const mark = marks[at];
      if (mark === "break") {
        current = null;
        continue;
      }
      const next = nextMark(marks, at, end);
      if (current === null) {
        current = next;
        size = 0;
      } else if (mark !== null && mark !== current) {
        current = mark;
        size = 0;
      } else if (mark === null && next !== current && size >= length) {
        // 다음 Unit의 첫 쪽이거나, 표시를 하나도 읽지 못한 중간 Unit이다.
        current = next === null ? null : Math.min(current + 1, next);
        size = 0;
      }
      result[at] = current;
      if (current !== null) size += 1;
    }
  }
  return result;
}

/** 본책과 워크북처럼 번호가 1부터 다시 시작하는 곳에서 나눈다. */
function sections(marks: Mark[]): [number, number][] {
  const starts = [0];
  let highest = 0;
  let lastBreak = 0;
  marks.forEach((mark, index) => {
    if (mark === "break") lastBreak = index;
    if (typeof mark !== "number") return;
    if (mark < highest - 1) {
      starts.push(Math.max(lastBreak, starts.at(-1)! + 1));
      highest = 0;
    }
    highest = Math.max(highest, mark);
  });
  return starts.map((start, index) => [start, starts[index + 1] ?? marks.length]);
}

/** Unit 하나가 보통 몇 쪽인지. */
function usualLength(marks: Mark[], start: number, end: number): number {
  const lengths: number[] = [];
  let unit = 0;
  let first = start;
  for (let at = start; at < end; at += 1) {
    const mark = marks[at];
    if (mark === "break") unit = 0;
    if (typeof mark !== "number" || mark === unit) continue;
    if (unit > 0 && mark === unit + 1) lengths.push(at - first);
    unit = mark;
    first = at;
  }
  lengths.sort((a, b) => a - b);
  return lengths[Math.floor(lengths.length / 2)] ?? 1;
}

function nextMark(marks: Mark[], from: number, end: number): number | null {
  for (let at = from; at < end; at += 1) {
    const mark = marks[at];
    if (mark === "break") return null;
    if (mark !== null) return mark;
  }
  return null;
}

/** "Chapter 8 to부정사"처럼 번호 뒤나 다음 줄에 적힌 제목. */
function titleOf(text: string, word: string, unit: number): string | null {
  const found = new RegExp(
    `(?:^|\\n)[^\\S\\n]*(?:${word})\\s*0?${unit}(?!\\d)[ .:·|\\-–—]*([^\\n]*)(?:\\n([^\\n]*))?`,
    "i",
  ).exec(text);
  const title = [found?.[1], found?.[2]]
    .map((line) => line?.replace(/\s+/g, " ").trim() ?? "")
    .find((line) => /[A-Za-z가-힣]{2}/.test(line));
  return title && title.length <= 80 ? title : null;
}

/** 붙여넣은 글과 Word 파일을 Unit 제목이 있는 줄에서 나눈다. 제목이 없으면 하나로 둔다. */
export function splitText(text: string): BodyPage[] {
  const clean = text.normalize("NFC").replace(/\r\n?/g, "\n").trim();
  if (!clean) return [];
  const heading = new RegExp(`^(?=\\s*(?:${HEADINGS.join("|")})\\s*\\d{1,2}(?!\\d))`, "gim");
  const parts = clean
    .split(heading)
    .map((part) => part.trim())
    .filter(Boolean);
  // 한 조각에 다른 Unit 번호가 나와도 제목 줄의 번호를 쓴다.
  return parts.map((part) => {
    const word = HEADINGS.find((item) => new RegExp(`^(?:${item})\\s*\\d`, "i").test(part));
    const unit = word ? numbersIn(part.split("\n")[0], word)[0] : undefined;
    return {
      unit_no: unit ?? null,
      unit_title: word && unit ? titleOf(part, word, unit) : null,
      text: part,
    };
  });
}

/**
 * 시험지에 쓰는 쪽과 표지·차례·Review처럼 Unit에 들지 않는 쪽. AI에는 앞의 것만 보낸다.
 * Unit을 하나도 찾지 못한 책은 모든 쪽을 쓴다.
 */
export function splitPages<T extends Pick<BodyPage, "unit_no">>(
  pages: readonly T[],
): { used: T[]; outside: T[] } {
  const used = pages.filter((page) => page.unit_no !== null);
  return used.length === 0
    ? { used: [...pages], outside: [] }
    : { used, outside: pages.filter((page) => page.unit_no === null) };
}

/** "74쪽 · Unit 1~9" */
export function bodySummary(pages: readonly Pick<BodyPage, "unit_no">[]): string {
  const units = [...new Set(pages.flatMap((page) => page.unit_no ?? []))].sort((a, b) => a - b);
  const found =
    units.length === 0
      ? "Unit을 찾지 못했습니다. 시험지는 쪽수로 범위를 정합니다"
      : units.length === 1
        ? `Unit ${units[0]}`
        : `Unit ${units[0]}~${units.at(-1)}`;
  return `${pages.length}쪽 · ${found}`;
}
