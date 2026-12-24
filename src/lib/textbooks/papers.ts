import type { Area } from "./areas";

export const RANGE_KINDS = ["unit", "page", "all"] as const;
export type RangeKind = (typeof RANGE_KINDS)[number];
/** 시험지의 범위. 책 전체이면 번호를 비운다. */
export type PaperRange = {
  range_kind: RangeKind;
  range_from: number | null;
  range_to: number | null;
};

export const NAME_FIELDS = { first: "첫 장에만", all: "모든 장에", none: "넣지 않음" } as const;
export type NameFields = keyof typeof NAME_FIELDS;

/** 교재에서 단원을 부르는 말. */
export const unitWord = (area: Area) => (area === "grammar" ? "Chapter" : "Unit");

/** "Unit 1~6", "12~40쪽", "책 전체" */
export function paperRange(area: Area, { range_kind, range_from, range_to }: PaperRange): string {
  if (range_kind === "all") return "책 전체";
  const numbers = range_from === range_to ? `${range_from}` : `${range_from}~${range_to}`;
  return range_kind === "page" ? `${numbers}쪽` : `${unitWord(area)} ${numbers}`;
}

/** "Unit 1~6 · Midterm" */
export const paperTitle = (area: Area, paper: PaperRange & { name: string | null }) =>
  [paperRange(area, paper), paper.name].filter(Boolean).join(" · ");

/** 범위 순서. Unit, 쪽수, 책 전체 순이고 같으면 좁은 범위와 이름이 먼저다. */
export function comparePapers(
  a: PaperRange & { name: string | null },
  b: PaperRange & { name: string | null },
): number {
  return (
    RANGE_KINDS.indexOf(a.range_kind) - RANGE_KINDS.indexOf(b.range_kind) ||
    (a.range_from ?? 0) - (b.range_from ?? 0) ||
    (a.range_to ?? 0) - (b.range_to ?? 0) ||
    (a.name ?? "").localeCompare(b.name ?? "", "ko", { numeric: true })
  );
}

const NUMBERS = String.raw`(\d{1,3})(?!\d)(?:\s*[-~–]\s*(?:units?|chapters?|ch|u)?\.?\s*(\d{1,3})(?!\d))?`;
// "Unit 1-6", "U1~3", "Ch.2", "1~6과", "12-40쪽", "p.12-40"
const RANGES: [RangeKind, RegExp][] = [
  ["unit", new RegExp(`(?<![a-z])(?:units?|chapters?|lessons?|ch|u)\\.?\\s*${NUMBERS}`, "i")],
  ["page", new RegExp(`(?<![a-z])(?:pages?|pp?)\\.?\\s*${NUMBERS}`, "i")],
  ["page", new RegExp(`${NUMBERS}\\s*(?:쪽|페이지)`)],
  ["unit", new RegExp(`${NUMBERS}\\s*(?:과|단원|챕터|유닛)`)],
];

/** 공식 시험지의 파일 이름에서 범위와 이름을 짐작한다. 찾지 못한 것은 비운다. */
export function guessPaper(
  fileName: string,
  bookName: string,
): { range: PaperRange | null; name: string } {
  let rest = fileName
    .normalize("NFC")
    .replace(/\.[^.]+$/, "")
    .replace(/[_\s]+/g, " ");
  const book = bookName
    .split(/\s+/)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s*");
  rest = rest.replace(new RegExp(book, "i"), " ");
  let range: PaperRange | null = null;
  for (const [kind, pattern] of RANGES) {
    const found = pattern.exec(rest);
    if (!found) continue;
    const from = Number(found[1]);
    const to = Number(found[2] ?? found[1]);
    if (from < 1 || to < from) continue;
    range = { range_kind: kind, range_from: from, range_to: to };
    rest = rest.replace(found[0], " ");
    break;
  }
  const name = rest
    .replace(/(^| )\d{6,8}(?= |$)/g, " ")
    .replace(/\(\d+\)|[()[\]]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s·,-]+|[\s·,-]+$/g, "")
    .slice(0, 100);
  return { range, name };
}
