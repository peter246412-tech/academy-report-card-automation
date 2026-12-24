import { describe, expect, it } from "vitest";
import { REPORT_ITEM_KEYS } from "@/lib/config/output";
import type { AverageRow, ReportCardRow } from "./report-cards";
import { buildReport, printChecks, reportFileName } from "./report-output";

const SUBJECTS = ["writing", "grammar", "reading"] as const;
const card = (values: Partial<ReportCardRow>) =>
  ({
    id: "card",
    student_name: "가상학생",
    student_status: "enrolled",
    class_id: "regular",
    class_name_snapshot: "Beginner1",
    school_grade_snapshot: 3,
    grammar_class_id: "grammar",
    vocab_book: null,
    wg_book: null,
    rl_book: null,
    rating_vocabulary: "Good",
    rating_homework: "Good",
    rating_participation: "Good",
    scores: {},
    comments: {},
    ...values,
  }) as ReportCardRow;
const average = (subject: string, class_id: string, value: number) =>
  ({ subject, class_id, average: value }) as AverageRow;

describe("buildReport", () => {
  const averages = [
    average("writing", "regular", 70.5),
    average("writing", "other", 10),
    average("grammar", "grammar", 60),
    average("grammar", "regular", 1),
  ];

  it("0점은 넣고 결시·미입력·평가하지 않은 과목은 코멘트까지 뺀다", () => {
    const report = buildReport(
      card({
        scores: { writing: "0", grammar: "X", listening: "90" },
        comments: { writing: "잘함", grammar: "결시", reading: "점수 없음", listening: "제외" },
      }),
      SUBJECTS,
      averages,
      REPORT_ITEM_KEYS,
    );
    expect(report.chart).toEqual([{ label: "Writing(Alpha)", score: 0, average: 70.5 }]);
    expect(report.comments).toEqual([{ label: "Writing(Alpha)", value: "잘함" }]);
  });

  it("Grammar는 문법반 평균, 나머지는 정규반 평균을 쓰고 평균이 없으면 비운다", () => {
    const report = buildReport(
      card({ scores: { writing: "80", grammar: "70", reading: "60" } }),
      SUBJECTS,
      averages,
      REPORT_ITEM_KEYS,
    );
    expect(report.chart.map((item) => item.average)).toEqual([70.5, 60, null]);
  });

  it("비어 있는 평가와 교재는 줄을 만들지 않고, 설정에서 끈 항목은 뺀다", () => {
    const filled = card({
      scores: { writing: "80" },
      comments: { writing: "잘함" },
      rating_homework: null,
      wg_book: "가상 쓰기",
    });
    const report = buildReport(filled, SUBJECTS, averages, REPORT_ITEM_KEYS);
    expect(report.attitude.map((row) => row.label)).toEqual(["Vocabulary", "Participation"]);
    expect(report.textbooks).toEqual([{ label: "Writing/Grammar", value: "가상 쓰기" }]);

    expect(buildReport(filled, SUBJECTS, averages, ["chart"])).toMatchObject({
      chart: [{ average: null }],
      attitude: [],
      textbooks: [],
      comments: [],
    });
    expect(buildReport(filled, SUBJECTS, averages, []).chart).toEqual([]);
  });
});

describe("printChecks", () => {
  const find = (cards: ReportCardRow[], show = REPORT_ITEM_KEYS) =>
    Object.fromEntries(
      printChecks(cards, SUBJECTS, show).map((check) => [check.key, check.students]),
    );
  const complete = card({
    scores: { writing: "80", grammar: "X", reading: "0" },
    comments: { writing: "가", reading: "나" },
  });

  it("다 채웠으면 알릴 것이 없다. 결시 과목의 코멘트는 없어도 된다", () => {
    expect(find([complete])).toEqual({});
  });

  it("점수가 하나도 없으면 인쇄에서 빼고, 다른 점검에는 다시 적지 않는다", () => {
    const absent = card({ scores: { writing: "X", grammar: "X", reading: "X" } });
    expect(find([absent, card({})])).toEqual({ empty: ["가상학생", "가상학생"] });
  });

  it("미입력 과목, 빈 코멘트, 빈 평가와 학년을 알려준다", () => {
    const partial = card({
      scores: { writing: "80" },
      comments: { writing: "  " },
      rating_homework: null,
      school_grade_snapshot: null,
      student_status: "withdrawn",
    });
    expect(find([partial])).toEqual({
      missing: ["가상학생(Grammar, Reading)"],
      comments: ["가상학생(Writing(Alpha))"],
      ratings: ["가상학생(Homework)"],
      grade: ["가상학생"],
      withdrawn: ["가상학생"],
    });
    expect(find([partial], ["chart"])).not.toHaveProperty("comments");
  });

  it("문법반이 없는 학생의 Grammar는 묻지 않는다", () => {
    expect(
      find([{ ...complete, grammar_class_id: null, scores: { writing: "80", reading: "0" } }]),
    ).toEqual({});
  });
});

it("파일 이름에 쓸 수 없는 글자는 바꾼다", () => {
  expect(reportFileName("2026-12-01", "Beginner1", "박샘플")).toBe(
    "2026년 12월_Beginner1_박샘플_영어성적표",
  );
  expect(reportFileName("2026-04-01", "A/B:반")).toBe("2026년 4월_A-B-반_영어성적표");
});
