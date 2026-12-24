import { describe, expect, it } from "vitest";
import {
  examDefaults,
  missingSubjects,
  parseScore,
  previousSubjects,
  type ExamClassRow,
  type ReportCardRow,
} from "./report-cards";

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

  it.each(["101", "-1", "85점", "8 5", "85.555", "1e2", "결시", "."])("%j는 저장하지 않는다", (input) =>
    expect(parseScore(input)).toBeUndefined(),
  );
});

it("0점, 결시, 해당 없음은 미입력으로 치지 않는다", () => {
  const card = (grammar_class_id: string | null, scores: ReportCardRow["scores"]) =>
    ({ grammar_class_id, scores }) as ReportCardRow;
  const subjects = ["writing", "grammar"] as const;
  expect(missingSubjects(card("반", { writing: "0", grammar: "X" }), subjects)).toEqual([]);
  expect(missingSubjects(card("반", { writing: "0" }), subjects)).toEqual(["grammar"]);
  expect(missingSubjects(card(null, {}), subjects)).toEqual(["writing"]);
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

it("직전 시험의 평가 과목을 찾고 이후 시험은 보지 않는다", () => {
  const row = (exam_id: string, output_month: string, subjects: string[], class_id = "반") =>
    ({ exam_id, output_month, subjects, class_id }) as ExamClassRow;
  const rows = [
    row("1", "2026-06-01", ["writing"]),
    row("2", "2026-10-01", ["writing", "reading"]),
    row("4", "2027-04-01", ["grammar"]),
    row("2", "2026-10-01", ["listening"], "다른 반"),
  ];
  const exam = { id: "3", output_month: "2026-12-01" };
  expect(previousSubjects(rows, "반", exam)).toEqual(["writing", "reading"]);
  expect(previousSubjects(rows, "처음", exam)).toBeNull();
});
