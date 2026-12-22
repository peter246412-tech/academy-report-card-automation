import { describe, expect, it } from "vitest";
import { parseCsv, parseScoreCsv } from "./score-import";

// 열 제목은 실제 시트와 같고, 내용은 모두 가상이다.
const HEADER =
  'dnfl ,시간,반 이름,학생 이름,Writing(Alpha) 점수,Grammar 점수,Reading 점수,"Listening,Speaking 점수",' +
  "Vocabulary,Homework,Participation,Vocabulary 교재명,Writing/Grammar 교재명,Reading/Listening 교재명," +
  "Grammar 평균그룹,Grade,Writing Comment,Grammar Comment,Reading Comment,Listening Comment," +
  "학생ID,Listening/speaking Comment,__반정렬순서";
const EMPTY = ",".repeat(22);

const row = (values: Record<number, string>) =>
  Array.from({ length: 23 }, (_, i) => values[i] ?? "").join(",");
const student = (values: Record<number, string> = {}) =>
  row({ 0: "월수", 1: "3:30-5:00", 2: "Beginner1", 3: "가상학생", ...values });
const parse = (...lines: string[]) => parseScoreCsv([HEADER, ...lines].join("\n"));

describe("parseCsv", () => {
  it("따옴표 안의 쉼표, 줄바꿈, 따옴표를 살린다", () => {
    expect(parseCsv('\uFEFFa,"b,1"\r\n"첫 줄\r\n둘째 ""줄""",d\r\ne,f')).toEqual([
      { line: 1, cells: ["a", "b,1"] },
      { line: 2, cells: ['첫 줄\n둘째 "줄"', "d"] },
      { line: 4, cells: ["e", "f"] },
    ]);
  });
});

describe("parseScoreCsv", () => {
  it("모든 열을 새 앱의 항목으로 옮긴다", () => {
    const { rows } = parse(
      student({
        4: "95",
        5: "88.5",
        6: "0",
        7: "X",
        8: "Perfect",
        9: "good",
        10: "Need Improvement",
        11: "단어책",
        12: "쓰기책",
        13: "읽기책",
        14: "B",
        15: "2학년",
        16: '"첫 줄, 쉼표\n둘째 줄"',
        19: "듣기 코멘트",
        20: "WP-가상",
      }),
    );
    expect(rows).toEqual([
      {
        line: 2,
        days: "월수",
        timeSlot: "3:30-5:00",
        className: "Beginner1",
        name: "가상학생",
        legacyId: "WP-가상",
        schoolGrade: 2,
        grammarClassName: "B",
        ratings: { vocabulary: "Perfect", homework: "Good", participation: "Need Improvement" },
        books: { vocab: "단어책", wg: "쓰기책", rl: "읽기책" },
        subjects: {
          writing: { score: { score: 95 }, comment: "첫 줄, 쉼표\n둘째 줄" },
          grammar: { score: { score: 88.5 }, comment: null },
          reading: { score: { score: 0 }, comment: null },
          listening: { score: { absent: true }, comment: "듣기 코멘트" },
        },
        errors: [],
      },
    ]);
  });

  it("반 사이의 빈 줄을 건너뛰고 미입력은 null로 둔다", () => {
    const { rows } = parse(student(), EMPTY, "", student({ 14: "default", 15: "3" }));
    expect(rows.map((r) => r.line)).toEqual([2, 5]);
    expect(rows[1]).toMatchObject({ grammarClassName: null, schoolGrade: 3, errors: [] });
    expect(rows[0].subjects.writing).toEqual({ score: null, comment: null });
  });

  it("Listening 코멘트 열이 둘이면 채워진 쪽을 쓴다", () => {
    expect(parse(student({ 21: "뒤쪽 열" })).rows[0].subjects.listening.comment).toBe("뒤쪽 열");
  });

  it("잘못된 값은 버리지 않고 알린다", () => {
    const { rows } = parse(
      student({ 4: "101", 5: "-1", 6: "구십", 8: "Great", 15: "중1", 20: "WP-1" }),
      student({ 2: "", 3: "", 4: "90", 20: "WP-1" }),
    );
    expect(rows[0].errors).toHaveLength(5);
    expect(rows[1].errors).toEqual([
      "학생 이름이 없습니다",
      "반 이름이 없습니다",
      "2번째 줄과 학생ID가 같습니다",
    ]);
  });

  it("필요한 열이 없으면 무엇이 없는지 알린다", () => {
    expect(parseScoreCsv("요일,시간,반 이름\n월수,3:30,A")).toEqual({
      rows: [],
      missingColumns: [
        "학생 이름",
        "Writing(Alpha) 점수",
        "Grammar 점수",
        "Reading 점수",
        "Listening,Speaking 점수",
      ],
    });
    expect(parseScoreCsv("").missingColumns).toHaveLength(6);
  });
});
