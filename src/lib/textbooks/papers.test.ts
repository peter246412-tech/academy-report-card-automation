import { describe, expect, it } from "vitest";
import { comparePapers, guessPaper, paperTitle, type PaperRange } from "./papers";

const range = (
  range_kind: PaperRange["range_kind"],
  range_from: number | null = null,
  range_to = range_from,
): PaperRange => ({ range_kind, range_from, range_to });

describe("범위 표시", () => {
  it.each([
    ["Unit 1~6 · Midterm", "reading", range("unit", 1, 6), "Midterm"],
    ["Chapter 3", "grammar", range("unit", 3), null],
    ["12~40쪽 · 1차", "reading", range("page", 12, 40), "1차"],
    ["책 전체 · Final", "grammar", range("all"), "Final"],
  ] as const)("%s", (title, area, value, name) => {
    expect(paperTitle(area, { ...value, name })).toBe(title);
  });

  it("범위 순서로 정렬한다", () => {
    const sorted = [
      { ...range("all"), name: null },
      { ...range("page", 3, 9), name: null },
      { ...range("unit", 10, 12), name: null },
      { ...range("unit", 2, 9), name: null },
      { ...range("unit", 2, 3), name: "B" },
      { ...range("unit", 2, 3), name: "A" },
    ].sort(comparePapers);
    expect(sorted.map((paper) => paperTitle("reading", paper))).toEqual([
      "Unit 2~3 · A",
      "Unit 2~3 · B",
      "Unit 2~9",
      "Unit 10~12",
      "3~9쪽",
      "책 전체",
    ]);
  });
});

describe("파일 이름에서 범위와 이름을 짐작한다", () => {
  it.each([
    ["가상리딩 9Z Unit 1-6 Midterm.pdf", range("unit", 1, 6), "Midterm"],
    ["가상리딩9Z_U1~U3_단원평가_20260401.pdf", range("unit", 1, 3), "단원평가"],
    ["가상리딩 9z Units 7 – 12 (Final) (1).pdf", range("unit", 7, 12), "Final"],
    ["1~6과 중간고사.pdf", range("unit", 1, 6), "중간고사"],
    ["Ch.2 Test.pdf", range("unit", 2), "Test"],
    ["p.12-40 확인.pdf", range("page", 12, 40), "확인"],
    ["12-40쪽.pdf", range("page", 12, 40), ""],
    // 책 이름의 숫자나 거꾸로 된 번호는 범위가 아니다.
    ["가상리딩 9Z Final Test.pdf", null, "Final Test"],
    ["Unit 6-1 Test.pdf", null, "Unit 6-1 Test"],
    ["Menu 3.pdf", null, "Menu 3"],
  ])("%s", (file, expected, name) => {
    expect(guessPaper(file.normalize("NFD"), "가상리딩 9Z")).toEqual({ range: expected, name });
  });

  it("교재 이름에 정규식 기호가 있어도 된다", () => {
    expect(guessPaper("W.W. (4) Unit 2.pdf", "W.W. (4)")).toEqual({
      range: range("unit", 2),
      name: "",
    });
  });
});
