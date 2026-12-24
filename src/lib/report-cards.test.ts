import { describe, expect, it } from "vitest";
import { examDefaults, isBlankCard, parseScore, type ReportCardRow } from "./report-cards";

describe("parseScore", () => {
  it.each([
    ["0", "0"],
    [" 85 ", "85"],
    ["085", "85"],
    ["85.50", "85.5"],
    ["100", "100"],
    ["８５", "85"],
    ["x", "X"],
    ["ㅌ", "X"],
    ["", null],
    ["  ", null],
  ])("%j → %j", (input, expected) => expect(parseScore(input)).toBe(expected));

  it.each(["101", "-1", "85점", "8 5", "85.555", "1e2", "결시", "."])(
    "%j는 저장하지 않는다",
    (input) => expect(parseScore(input)).toBeUndefined(),
  );
});

it("점수, 코멘트, 평가를 하나라도 넣으면 빈 성적표가 아니다", () => {
  const card = (values: Partial<ReportCardRow>) =>
    ({ is_target: true, vocab_book: "책", scores: {}, comments: {}, ...values }) as ReportCardRow;
  expect(isBlankCard(card({}))).toBe(true);
  expect(isBlankCard(card({ scores: { writing: null }, comments: { writing: null } }))).toBe(true);
  for (const values of [
    { scores: { writing: "0" } },
    { scores: { writing: "X" } },
    { comments: { reading: "잘함" } },
    { rating_homework: "Good" },
    { is_target: false },
  ]) {
    expect(isBlankCard(card(values))).toBe(false);
  }
});

it("시험 주기에 맞춰 출력월과 제목을 제안한다", () => {
  expect(examDefaults({ year: 2026, quarter: 2 }, "midterm")).toEqual({
    outputMonth: "2026-04",
    reportTitle: "English Achievement Report – 1st Semester Midterm 2026",
  });
  expect(examDefaults({ year: 2026, quarter: 4 }, "final")).toEqual({
    outputMonth: "2026-12",
    reportTitle: "English Achievement Report – 2nd Semester Finalterm 2026",
  });
  expect(examDefaults({ year: 2027, quarter: 1 }, "midterm").outputMonth).toBe("2027-01");
  expect(examDefaults({ year: 2027, quarter: 3 }, "final").outputMonth).toBe("2027-09");
});
