import { describe, expect, it } from "vitest";
import type { Subject } from "@/lib/config/report";
import { planImport, type ImportStudent } from "./import-plan";
import type { ReportCardRow } from "./report-cards";
import type { ScoreImportRow } from "./score-import";

const row = (
  line: number,
  name: string,
  className: string,
  {
    scores = {},
    ...extra
  }: Partial<ScoreImportRow> & { scores?: Partial<Record<Subject, string>> } = {},
): ScoreImportRow => ({
  line,
  name,
  className,
  days: "월수",
  timeSlot: "3:30-5:00",
  legacyId: `WP-${line}`,
  schoolGrade: null,
  grammarClassName: null,
  ratings: { vocabulary: null, homework: null, participation: null },
  books: { vocab: null, wg: null, rl: null },
  subjects: {
    writing: { score: scores.writing ?? null, comment: null },
    grammar: { score: scores.grammar ?? null, comment: null },
    reading: { score: scores.reading ?? null, comment: null },
    listening: { score: scores.listening ?? null, comment: null },
  },
  errors: [],
  ...extra,
});
const student = (
  id: string,
  name: string,
  regular_class_name: string | null,
  legacy_id: string | null = null,
): ImportStudent => ({ id, name, regular_class_name, legacy_id });

const plan = (input: Partial<Parameters<typeof planImport>[0]>) =>
  planImport({
    rows: [],
    students: [],
    classes: [
      { id: "c1", kind: "regular", name: "Beginner1", is_active: true },
      { id: "g1", kind: "grammar", name: "A", is_active: true },
      { id: "c9", kind: "regular", name: "Inter2", is_active: false },
    ],
    levels: [
      { id: "l1", name: "Beginner" },
      { id: "l2", name: "Pre-inter" },
      { id: "l3", name: "Inter" },
    ],
    cards: [],
    followsStudents: true,
    ...input,
  });

describe("학생 연결", () => {
  it("학생ID, 다음으로 이름과 반이 같은 한 명을 기존 학생으로 본다", () => {
    const { rows } = plan({
      rows: [row(2, "가", "Beginner 1"), row(3, "나", "Beginner1"), row(4, "다", "Beginner1")],
      students: [
        student("s1", "가", "Inter1", "WP-2"),
        student("s2", "나", "Beginner1"),
        // 이름은 같지만 학생ID가 다르면 다른 학생이다.
        student("s3", "다", "Beginner1", "WP-다름"),
      ],
    });
    expect(rows.map((item) => [item.status, item.studentId])).toEqual([
      ["existing", "s1"],
      ["existing", "s2"],
      ["new", null],
    ]);
  });

  it("동명이인이거나 반이 다르면 고르게 하고, 고른 대로 처리한다", () => {
    const input = {
      rows: [row(2, "가", "Beginner1"), row(3, "나", "Beginner1", { grammarClassName: "새문법" })],
      students: [
        student("s1", "가", "Beginner1"),
        student("s2", "가", "Beginner1"),
        student("s3", "나", "Inter1"),
      ],
    };
    expect(plan(input).rows.map((item) => item.status)).toEqual(["choose", "choose"]);
    expect(
      plan({ ...input, choices: { 2: "s2", 3: "new" } }).rows.map((item) => [
        item.status,
        item.studentId,
      ]),
    ).toEqual([
      ["existing", "s2"],
      ["new", null],
    ]);
    // 건너뛴 줄 때문에 반을 만들지 않는다.
    expect(plan({ ...input, choices: { 2: "skip", 3: "skip" } }).newClasses).toEqual([]);
  });

  it("두 줄이 같은 학생이 되면 막고, 학생ID 없이 이름과 반이 같은 줄은 고르게 한다", () => {
    const twice = plan({
      rows: [
        row(2, "가", "Beginner1", { legacyId: null }),
        row(3, "가", "Beginner1", { legacyId: null }),
      ],
      students: [student("s1", "가", "Beginner1")],
      choices: { 3: "s1" },
    });
    expect(twice.rows[1].errors).toEqual(["2번째 줄과 같은 학생입니다"]);
    const fresh = plan({
      rows: [
        row(2, "라", "Beginner1", { legacyId: null }),
        row(3, "라", "Beginner1", { legacyId: null }),
      ],
    });
    expect(fresh.rows.map((item) => item.status)).toEqual(["new", "choose"]);
  });
});

it("없는 반은 레벨을 찾아 한 번만 만들고, 예전 반 이름을 바꾼다", () => {
  const { newClasses, rows } = plan({
    rows: [
      row(2, "가", "Pre-Inter4", {
        scores: { writing: "0", listening: "X" },
        grammarClassName: "b",
      }),
      row(3, "나", "Inter 2", { scores: { reading: "80" }, grammarClassName: "a" }),
      row(4, "다", "Beginner1", { scores: { writing: "80" } }),
      row(5, "라", "모르는반"),
    ],
  });
  expect(newClasses).toEqual([
    { kind: "regular", name: "Inter2", levelId: "l3", days: "월수", timeSlot: "3:30-5:00" },
    { kind: "grammar", name: "b", levelId: null, days: null, timeSlot: null },
  ]);
  expect(rows[3]).toMatchObject({ status: "error" });
});

it("문법반 없이 Grammar 점수만 있으면 알려준다", () => {
  const { rows } = plan({
    rows: [
      row(2, "가", "Beginner1", { scores: { grammar: "80" } }),
      row(3, "나", "Beginner1", { scores: { grammar: "X" } }),
      row(4, "다", "Beginner1", { scores: { grammar: "80" }, grammarClassName: "A" }),
    ],
  });
  expect(rows.map((item) => item.warnings.length)).toEqual([1, 0, 0]);
});

it("작성 중인 성적표는 파일의 학년과 문법반을 쓰지 않는다", () => {
  const input = {
    rows: [
      row(2, "가", "Beginner1", {
        scores: { grammar: "80" },
        schoolGrade: 5,
        grammarClassName: "A",
      }),
    ],
    students: [student("s1", "가", "Beginner1", "WP-2")],
    cards: [
      {
        student_id: "s1",
        class_id: "c1",
        school_grade_snapshot: 4,
        grammar_class_id: null,
        scores: { grammar: "80" },
        comments: {},
        is_target: true,
      } as unknown as ReportCardRow,
    ],
  };
  const result = (followsStudents: boolean) => {
    const [item] = plan({ ...input, followsStudents }).rows;
    return [item.differs, item.warnings.length];
  };
  expect(result(true)).toEqual([0, 1]);
  expect(result(false)).toEqual([1, 0]);
});

it("이미 입력된 값과 다른 칸을 센다. 빈칸과 같은 값은 세지 않는다", () => {
  const card = {
    student_id: "s1",
    class_id: "c1",
    scores: { writing: "80", grammar: "X" },
    comments: {},
    is_target: true,
    vocab_book: "책",
  } as unknown as ReportCardRow;
  const differs = (item: ReportCardRow) =>
    plan({
      rows: [
        row(2, "가", "Beginner1", {
          scores: { writing: "90", grammar: "X", reading: "70" },
          books: { vocab: "다른 책", wg: null, rl: null },
        }),
      ],
      students: [student("s1", "가", "Beginner1", "WP-2")],
      cards: [item],
    }).rows[0].differs;
  expect(differs(card)).toBe(2);
  // 저절로 들어간 교재만 있는 빈 성적표는 파일의 값으로 채운다.
  expect(differs({ ...card, scores: {} })).toBe(0);
});
