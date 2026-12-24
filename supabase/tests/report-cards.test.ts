import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, expectRejected, runFile, setClaims } from "./database";

const ADMIN = "00000000-0000-4000-8000-000000000000";
const TEACHER = "00000000-0000-4000-8000-000000000007";
const STRANGER = "00000000-0000-4000-8000-000000000008";

let db: PGlite;
let exam: string;

const rows = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
  (await db.query<T>(sql, params)).rows;
const value = async <T>(sql: string, params: unknown[] = []) =>
  Object.values((await rows(sql, params))[0])[0] as T;

const classId = (name: string, kind = "regular") =>
  value<string>("select id from classes where name = $1 and kind = $2", [name, kind]);
const addStudent = async (name: string, regular: string, grammar: string | null = null) =>
  value<string>("select register_student($1, 3, '2026-09-01', $2, $3)", [
    name,
    await classId(regular),
    grammar && (await classId(grammar, "grammar")),
  ]);
const start = async (name: string, subjects: string[]) =>
  value<number>("select start_exam_class($1, $2, $3)", [exam, await classId(name), subjects]);
const cardId = (student: string) =>
  value<string>("select id from report_cards where student_id = $1 and exam_id = $2", [
    student,
    exam,
  ]);

type Change = { card_id: string; field: string; value: string | null; expected?: string | null };
const save = (changes: Change[]) =>
  value<unknown[]>("select save_report_cells($1)", [JSON.stringify(changes)]);
const score = async (student: string, scores: Record<string, string | null>) => {
  const card_id = await cardId(student);
  const conflicts = await save(
    Object.entries(scores).map(([subject, value]) => ({
      card_id,
      field: `score.${subject}`,
      value,
    })),
  );
  expect(conflicts).toEqual([]);
};
const averages = async () =>
  Object.fromEntries(
    (
      await rows<{ key: string; average: string }>(
        "select class_name || ' ' || subject as key, average from exam_averages where exam_id = $1",
        [exam],
      )
    ).map((row) => [row.key, Number(row.average)]),
  );

type Ranking = { name: string; rank: number; total: number; average: number }[];
const preview = async (name: string, criteria = "total") =>
  value<{
    missing: string[];
    ranking: Ranking;
    unranked: { name: string; reason: string; scores: Record<string, unknown> }[];
  }>("select award_preview($1, $2, $3)", [
    exam,
    await classId(name),
    criteria,
  ]);
const places = (ranking: Ranking) => ranking.map((item) => `${item.rank} ${item.name}`);

beforeAll(async () => {
  db = await createDatabase();
  await runFile(db, "preview/seed.sql");
  await db.exec(`
    insert into staff_allowlist (email, name) values ('teacher@example.com', '가상 선생님');
    insert into auth.users (id, email)
    values ('${TEACHER}', 'teacher@example.com'), ('${STRANGER}', 'stranger@example.com');
  `);
}, 30_000);
afterAll(() => db.close());

beforeEach(async () => {
  await db.exec("begin");
  await setClaims(db, ADMIN);
  await db.exec("set local role authenticated");
  exam = await value(`
    select save_exam(null, id, 'final', '가상 성적표', 'Report cards for', '2026-12-01', null)
    from terms where quarter = 4`);
});
afterEach(async () => {
  await db.exec("rollback");
});

describe("성적표 만들기", () => {
  it("그 반의 재원생으로 만들고 휴원생은 뺀다. 반·학년·교재·문법반을 그때 값으로 남긴다", async () => {
    // Beginner1에는 박샘플(재원)과 최보기(휴원)가 있다.
    expect(await start("Beginner1", ["writing", "grammar"])).toBe(1);
    const read = () =>
      rows(
        `select student_name, class_name_snapshot, school_grade_snapshot, grammar_class_name_snapshot,
           vocab_book from report_card_list where exam_id = $1`,
        [exam],
      );
    const created = [
      {
        student_name: "박샘플",
        class_name_snapshot: "Beginner1",
        school_grade_snapshot: 3,
        grammar_class_name_snapshot: "B",
        vocab_book: "가상 단어 2",
      },
    ];
    expect(await read()).toEqual(created);

    const student = await value<string>("select id from students where name = '박샘플'");
    await db.query("select assign_class($1, 'regular', $2, $3, private.today())", [
      student,
      await classId("Inter1"),
      await classId("Beginner1"),
    ]);
    expect(await read()).toEqual(created);
    // 이미 다른 반에서 시험을 본 학생은 새로 시작하는 반에 넣지 않는다.
    await start("Inter1", ["writing"]);
    expect(await rows("select 1 from report_cards where student_id = $1", [student])).toHaveLength(1);
    await expectRejected(db, "select add_report_card($1, $2, $3)", /student_in_other_class/, [
      exam,
      await classId("Inter1"),
      student,
    ]);
  });

  it("같은 반을 두 번 시작하거나 같은 분기에 같은 시험을 또 만들 수 없다", async () => {
    await start("Beginner1", ["writing"]);
    await expectRejected(db, "select start_exam_class($1, $2, '{writing}')", /stale_data/, [
      exam,
      await classId("Beginner1"),
    ]);
    await expectRejected(
      db,
      `select save_exam(null, id, 'final', '제목', '', '2026-12-01', null) from terms where quarter = 4`,
      /exams_one_kind_per_term/,
    );
  });
});

describe("칸 저장", () => {
  it("0점, 결시, 빈칸을 서로 다르게 저장한다", async () => {
    const [zero, absent, blank] = [
      await addStudent("영점", "Starter1"),
      await addStudent("결시", "Starter1"),
      await addStudent("빈칸", "Starter1"),
    ];
    await start("Starter1", ["writing"]);
    await score(zero, { writing: "0" });
    await score(absent, { writing: "X" });
    await score(blank, { writing: "50" });
    await save([
      { card_id: await cardId(blank), field: "score.writing", value: null, expected: "50" },
    ]);
    expect(
      await rows(
        `select st.name, s.score::text, s.absent from report_card_subjects s
         join report_cards c on c.id = s.report_card_id join students st on st.id = c.student_id
         order by st.name`,
      ),
    ).toEqual([
      { name: "결시", score: null, absent: true },
      { name: "빈칸", score: null, absent: false },
      { name: "영점", score: "0.00", absent: false },
    ]);
  });

  it("다른 사람이 먼저 바꾼 칸은 덮어쓰지 않고 지금 값을 돌려준다", async () => {
    const student = await addStudent("충돌", "Starter1");
    await start("Starter1", ["writing", "reading"]);
    const card_id = await cardId(student);
    await score(student, { writing: "80" });
    expect(
      await save([
        { card_id, field: "score.writing", value: "90", expected: null },
        { card_id, field: "score.reading", value: "77.5", expected: null },
      ]),
    ).toEqual([{ card_id, field: "score.writing", current: "80" }]);
    expect(await value("select scores from report_card_list where id = $1", [card_id])).toEqual({
      writing: "80",
      reading: "77.5",
    });
  });

  it("점수만 바꿔도 마지막 수정자가 남는다", async () => {
    const student = await addStudent("수정자", "Starter1");
    await start("Starter1", ["writing"]);
    await setClaims(db, TEACHER);
    await score(student, { writing: "80" });
    expect(
      await value("select updated_by_name from report_card_list where student_id = $1", [student]),
    ).toBe("가상 선생님");
  });

  it("범위를 벗어난 점수와 없는 평가는 저장하지 않는다", async () => {
    const student = await addStudent("범위", "Starter1");
    await start("Starter1", ["writing"]);
    const card_id = await cardId(student);
    for (const [field, bad] of [
      ["score.writing", "101"],
      ["score.writing", "-1"],
      ["rating_homework", "Bad"],
      ["is_target", "false"],
    ]) {
      await expectRejected(db, "select save_report_cells($1)", /check constraint|unknown_field/, [
        JSON.stringify([{ card_id, field, value: bad, expected: null }]),
      ]);
    }
  });
});

describe("평균", () => {
  it("0점은 넣고 결시와 빈칸은 빼며 소수 첫째 자리로 반올림한다", async () => {
    const names = ["가", "나", "다", "라", "마"];
    const students = [];
    for (const name of names) students.push(await addStudent(name, "Beginner2"));
    await start("Beginner2", ["writing"]);
    // (0 + 80 + 90) / 3 = 56.666…
    await score(students[0], { writing: "0" });
    await score(students[1], { writing: "80" });
    await score(students[2], { writing: "90" });
    await score(students[3], { writing: "X" });
    expect(await averages()).toEqual({ "Beginner2 writing": 56.7 });
    // (0 + 80 + 90 + 55) / 4 = 56.25. 5는 올린다.
    await score(students[4], { writing: "55" });
    expect(await averages()).toEqual({ "Beginner2 writing": 56.3 });
  });

  it("Grammar는 정규반이 달라도 시험 당시 같은 문법반끼리 낸다", async () => {
    const a1 = await addStudent("에이하나", "Starter1", "A");
    const a2 = await addStudent("에이둘", "Beginner2", "A");
    const b1 = await addStudent("비하나", "Starter1", "B");
    const none = await addStudent("없음", "Starter1");
    await start("Starter1", ["grammar"]);
    await start("Beginner2", ["grammar"]);
    await score(a1, { grammar: "70" });
    await score(a2, { grammar: "91" });
    await score(b1, { grammar: "40" });
    await score(none, { grammar: "100" });
    expect(await averages()).toEqual({ "A grammar": 80.5, "B grammar": 40 });

    // 시험 후 문법반을 옮겨도 평균은 그대로다.
    await db.query("select assign_class($1, 'grammar', $2, $3, private.today())", [
      a1,
      await classId("B", "grammar"),
      await classId("A", "grammar"),
    ]);
    expect(await averages()).toEqual({ "A grammar": 80.5, "B grammar": 40 });
  });

  it("문법반이 없는 학생의 Grammar는 해당 없음이라 미입력으로 세지 않는다", async () => {
    await addStudent("문법없음", "Starter1");
    await addStudent("문법있음", "Starter1", "A");
    await start("Starter1", ["grammar"]);
    expect(
      await value("select missing_count from exam_class_list where exam_id = $1", [exam]),
    ).toBe(1);
  });

  it("시험 후 퇴원한 학생은 넣고, 대상에서 뺀 학생과 평가하지 않는 과목은 뺀다", async () => {
    const [left, removed, stay] = [
      await addStudent("퇴원", "Beginner2"),
      await addStudent("제외", "Beginner2"),
      await addStudent("재원", "Beginner2"),
    ];
    await start("Beginner2", ["writing", "reading"]);
    for (const [student, points] of [
      [left, "100"],
      [removed, "0"],
      [stay, "50"],
    ]) {
      await score(student, { writing: points, reading: points });
    }
    await db.query("select set_student_status($1, 'withdrawn', 'enrolled', private.today())", [
      left,
    ]);
    await db.query("select remove_report_card($1)", [await cardId(removed)]);
    await db.query("select save_exam_subjects($1, $2, '{writing}', '{writing,reading}')", [
      exam,
      await classId("Beginner2"),
    ]);
    expect(await averages()).toEqual({ "Beginner2 writing": 75 });

    // 다시 넣으면 입력했던 점수가 그대로 있다.
    await db.query("select add_report_card($1, $2, $3)", [
      exam,
      await classId("Beginner2"),
      removed,
    ]);
    expect(await averages()).toEqual({ "Beginner2 writing": 50 });
  });

  it("분기를 잠그면 평균이 고정되고 성적을 고칠 수 없다. 잠금을 풀면 다시 계산한다", async () => {
    const student = await addStudent("잠금", "Beginner2");
    await start("Beginner2", ["writing"]);
    await score(student, { writing: "80" });
    const card = await cardId(student);
    await db.query("select lock_term(id) from terms where quarter = 4");
    expect(await rows("select average::float, score_count from exam_average_snapshots")).toEqual([
      { average: 80, score_count: 1 },
    ]);
    expect(await averages()).toEqual({ "Beginner2 writing": 80 });

    const change = JSON.stringify([
      { card_id: card, field: "score.writing", value: "90", expected: "80" },
    ]);
    await expectRejected(db, "select save_report_cells($1)", /term_locked/, [change]);
    await expectRejected(db, "update report_cards set vocab_book = 'x'", /term_locked/);
    await expectRejected(db, "update report_card_subjects set score = 1", /term_locked/);
    await expectRejected(db, "update exam_classes set subjects = '{reading}'", /term_locked/);
    await expectRejected(db, "update exams set report_title = 'x'", /term_locked/);
    await expectRejected(db, "update exam_average_snapshots set average = 1", /permission denied/);
    await expectRejected(
      db,
      `insert into award_results (exam_id, class_id, criteria, top_n, result)
       select exam_id, class_id, 'total', 1, '[]' from exam_classes`,
      /term_locked/,
    );

    await db.query("select unlock_term(id, '정정') from terms where quarter = 4");
    await db.query("select save_report_cells($1)", [change]);
    expect(await averages()).toEqual({ "Beginner2 writing": 90 });
    await db.query("select lock_term(id) from terms where quarter = 4");
    expect(await averages()).toEqual({ "Beginner2 writing": 90 });
  });
});

describe("시상", () => {
  const setup = async (scores: Record<string, Record<string, string | null>>) => {
    await db.exec("reset role");
    await db.exec("update class_enrollments set end_date = private.today() where end_date is null");
    await db.exec("set local role authenticated");
    const students: Record<string, string> = {};
    for (const name of Object.keys(scores)) students[name] = await addStudent(name, "Inter1", "A");
    await start("Inter1", ["writing", "grammar"]);
    for (const [name, values] of Object.entries(scores)) await score(students[name], values);
    return students;
  };
  const confirm = async (topN: number, ranking: Ranking, criteria = "total") =>
    db.query("select confirm_award($1, $2, $3, $4, $5)", [
      exam,
      await classId("Inter1"),
      criteria,
      topN,
      JSON.stringify(ranking),
    ]);

  it("동점은 같은 순위이고 다음 순위를 건너뛴다. Grammar도 총점에 넣는다", async () => {
    await setup({
      가: { writing: "90", grammar: "90" },
      나: { writing: "100", grammar: "70" },
      다: { writing: "80", grammar: "90" },
      라: { writing: "0", grammar: "60" },
    });
    const { ranking } = await preview("Inter1");
    expect(places(ranking)).toEqual(["1 가", "2 나", "2 다", "4 라"]);
    expect(ranking.map((item) => item.total)).toEqual([180, 170, 170, 60]);
    expect(places((await preview("Inter1", "average")).ranking)).toEqual(places(ranking));
    // 과목별 시상도 정규반 안에서 매긴다.
    expect(places((await preview("Inter1", "grammar")).ranking)).toEqual([
      "1 가",
      "1 다",
      "3 나",
      "4 라",
    ]);
    await expectRejected(db, "select award_preview($1, $2, 'reading')", /subject_not_assessed/, [
      exam,
      await classId("Inter1"),
    ]);
  });

  it("다른 정규반 학생은 문법반이 같아도 섞지 않는다", async () => {
    await setup({ 가: { writing: "50", grammar: "50" } });
    const other = await addStudent("다른반", "Beginner2", "A");
    await start("Beginner2", ["grammar"]);
    await score(other, { grammar: "100" });
    expect(places((await preview("Inter1", "grammar")).ranking)).toEqual(["1 가"]);
  });

  it("결시가 있는 학생은 대상에서 빼고, 미입력이 있으면 확정할 수 없다", async () => {
    const students = await setup({
      가: { writing: "90", grammar: "90" },
      나: { writing: "100", grammar: "X" },
      다: { writing: "100", grammar: null },
    });
    const before = await preview("Inter1");
    expect(before.missing).toEqual(["다"]);
    expect(places(before.ranking)).toEqual(["1 가"]);
    await expectRejected(
      db,
      "select confirm_award($1, $2, 'total', 3, $3)",
      /award_missing_scores/,
      [exam, await classId("Inter1"), JSON.stringify(before.ranking)],
    );

    await score(students.다, { grammar: "0" });
    const after = await preview("Inter1");
    expect(places(after.ranking)).toEqual(["1 가", "2 다"]);
    // 미리보기 이후 점수가 바뀌었으면 확정하지 않는다.
    await expectRejected(db, "select confirm_award($1, $2, 'total', 3, $3)", /stale_data/, [
      exam,
      await classId("Inter1"),
      JSON.stringify(before.ranking),
    ]);
    await confirm(3, after.ranking);
    expect(await rows("select criteria, top_n, confirmed_by_name from award_result_list")).toEqual([
      { criteria: "total", top_n: 3, confirmed_by_name: "미리보기" },
    ]);
  });

  it("Grammar가 해당 없음인 학생은 총점 시상에서만 빼고, 평균은 응시한 과목으로 낸다", async () => {
    const students = await setup({
      가: { writing: "90", grammar: "70" },
      나: { writing: "85", grammar: null },
      다: { writing: "100", grammar: "X" },
    });
    await save([
      {
        card_id: await cardId(students.나),
        field: "grammar_class",
        value: null,
        expected: await classId("A", "grammar"),
      },
    ]);
    const total = await preview("Inter1");
    expect(total.missing).toEqual([]);
    expect(places(total.ranking)).toEqual(["1 가"]);
    expect(total.unranked).toMatchObject([
      { name: "나", reason: "na", scores: { writing: 85, grammar: "na" } },
      { name: "다", reason: "absent", scores: { writing: 100, grammar: "X" } },
    ]);
    // 가의 평균은 80, 나는 Writing만으로 85다.
    const average = await preview("Inter1", "average");
    expect(places(average.ranking)).toEqual(["1 나", "2 가"]);
    expect(average.ranking.map((item) => item.average)).toEqual([85, 80]);
    expect(places((await preview("Inter1", "writing")).ranking)).toEqual(["1 가", "2 나"]);
    expect(places((await preview("Inter1", "grammar")).ranking)).toEqual(["1 가"]);
    await confirm(1, average.ranking, "average");
  });

  it("시험 후 퇴원한 학생은 순위에서 빼고 따로 보여주며, 확정을 막지 않는다", async () => {
    const students = await setup({
      가: { writing: "80", grammar: "80" },
      나: { writing: "100", grammar: null },
    });
    await db.query("select set_student_status($1, 'withdrawn', 'enrolled', private.today())", [
      students.나,
    ]);
    const after = await preview("Inter1");
    expect(after.missing).toEqual([]);
    expect(places(after.ranking)).toEqual(["1 가"]);
    expect(after.unranked).toMatchObject([
      { name: "나", reason: "withdrawn", scores: { writing: 100, grammar: null } },
    ]);
    await confirm(1, after.ranking);
  });

  it("분기를 잠근 뒤에 퇴원한 학생은 그 분기의 순위표에 그대로 있다", async () => {
    const students = await setup({ 가: { writing: "80", grammar: "80" } });
    await db.query("select lock_term(id) from terms where quarter = 4");
    await db.query("reset role");
    // 분기를 잠근 다음 날 퇴원한 것으로 만든다.
    await db.query(
      "update students set status = 'withdrawn', withdrawn_at = private.today() + 1 where id = $1",
      [students.가],
    );
    expect(places((await preview("Inter1")).ranking)).toEqual(["1 가"]);
  });

  it("확정한 순위표는 점수가 바뀌어도 남고, 다시 확정하면 바뀐다", async () => {
    const students = await setup({
      가: { writing: "90", grammar: "90" },
      나: { writing: "80", grammar: "80" },
    });
    await confirm(1, (await preview("Inter1")).ranking);
    await save([
      { card_id: await cardId(students.나), field: "score.writing", value: "100", expected: "80" },
      { card_id: await cardId(students.나), field: "score.grammar", value: "100", expected: "80" },
    ]);
    const stored = async () => places(await value<Ranking>("select result from award_results"));
    expect(await stored()).toEqual(["1 가", "2 나"]);
    await confirm(1, (await preview("Inter1")).ranking);
    expect(await stored()).toEqual(["1 나", "2 가"]);
  });
});

describe("AI가 다듬은 코멘트 저장", () => {
  it("원문을 남기고, 그 사이 고친 과목은 건너뛴다", async () => {
    const student = await addStudent("코멘트", "Starter1");
    await start("Starter1", ["writing", "reading"]);
    const card_id = await cardId(student);
    await save([
      { card_id, field: "comment.writing", value: "원문 1" },
      { card_id, field: "comment.reading", value: "먼저 고침" },
    ]);
    const polish = (comments: unknown[]) =>
      value("select save_polished_comments($1, $2)", [card_id, JSON.stringify(comments)]);
    expect(
      await polish([
        { subject: "writing", source: "원문 1", polished: "다듬음 1" },
        { subject: "reading", source: "원문 2", polished: "다듬음 2" },
      ]),
    ).toEqual(["writing"]);
    expect(await polish([{ subject: "writing", source: "다듬음 1", polished: " " }])).toEqual([]);
    // 두 번 다듬어도 처음 원문을 남긴다.
    await polish([{ subject: "writing", source: "다듬음 1", polished: "다듬음 1-2" }]);
    const read = () =>
      rows("select comments, originals from report_card_list where id = $1", [card_id]);
    expect(await read()).toEqual([
      {
        comments: { writing: "다듬음 1-2", reading: "먼저 고침" },
        originals: { writing: "원문 1", reading: null },
      },
    ]);
    await db.query("select restore_comment($1, 'writing', '다듬음 1-2')", [card_id]);
    expect(await read()).toEqual([
      {
        comments: { writing: "원문 1", reading: "먼저 고침" },
        originals: { writing: null, reading: null },
      },
    ]);
  });
});

describe("기존 성적 가져오기", () => {
  const row = (extra: object = {}) => ({
    student_id: null,
    name: "가져온학생",
    legacy_id: "WP-TEST-1",
    school_grade: 4,
    class_name: "new class 1",
    grammar_class_name: "A",
    vocab_book: "가상 교재",
    rating_homework: "Good",
    subjects: {
      writing: { score: "88.5", comment: "첫 줄\n둘째 줄" },
      grammar: { score: "X", comment: null },
      reading: { score: null, comment: null },
      listening: { score: "0", comment: null },
    },
    ...extra,
  });
  const run = async (imported: object[], { overwrite = false, newClass = false } = {}) =>
    value<{ cards: number; new_students: number }>(
      "select import_report_cards($1, $2, $3, $4, '2026-10-01', $5)",
      [
        exam,
        JSON.stringify(
          newClass
            ? [
                {
                  kind: "regular",
                  name: "New-Class1",
                  level_id: await value("select id from levels where name = 'Inter'"),
                  days: "월수",
                  time_slot: null,
                },
              ]
            : [],
        ),
        JSON.stringify([{ class_name: "New Class1", subjects: ["writing", "listening"] }]),
        JSON.stringify(imported),
        overwrite,
      ],
    );
  const read = () =>
    rows(
      `select student_id, class_name_snapshot, vocab_book, rating_homework, scores, comments
       from report_card_list where exam_id = $1`,
      [exam],
    );

  it("없던 반과 학생을 만들고, 다시 올려도 늘지 않으며 입력된 값을 지키다가 고르면 바꾼다", async () => {
    expect(await run([row()], { newClass: true })).toEqual({ cards: 1, new_students: 1 });
    const [first] = await read();
    expect(first).toMatchObject({
      class_name_snapshot: "New-Class1",
      vocab_book: "가상 교재",
      scores: { writing: "88.5", grammar: "X", listening: "0" },
      comments: { writing: "첫 줄\n둘째 줄" },
    });
    expect(
      await rows(
        "select legacy_id, regular_class_name, grammar_class_name from student_list where name = '가져온학생'",
      ),
    ).toEqual([
      { legacy_id: "WP-TEST-1", regular_class_name: "New-Class1", grammar_class_name: "A" },
    ]);

    const changed = row({
      student_id: first.student_id,
      vocab_book: null,
      rating_homework: "Perfect",
      subjects: {
        writing: { score: "70", comment: null },
        reading: { score: "60", comment: "새 코멘트" },
        listening: { score: null, comment: null },
      },
    });
    expect(await run([changed])).toEqual({ cards: 1, new_students: 0 });
    expect(await read()).toMatchObject([
      {
        vocab_book: "가상 교재",
        rating_homework: "Good",
        scores: { writing: "88.5", grammar: "X", reading: "60", listening: "0" },
        comments: { writing: "첫 줄\n둘째 줄", reading: "새 코멘트" },
      },
    ]);
    await run([changed], { overwrite: true });
    expect(await read()).toMatchObject([
      {
        vocab_book: "가상 교재",
        rating_homework: "Perfect",
        scores: { writing: "70", grammar: "X", reading: "60", listening: "0" },
        comments: { writing: "첫 줄\n둘째 줄", reading: "새 코멘트" },
      },
    ]);
  });

  it("같은 학생ID를 새 학생으로 다시 등록하지 않고, 하나라도 틀리면 모두 취소한다", async () => {
    await run([row()], { newClass: true });
    const count = () => value("select count(*)::int from students");
    const before = await count();
    const call = "select import_report_cards($1, '[]', '[]', $2, '2026-10-01', false)";
    for (const [bad, message] of [
      [row(), /students_legacy_id_key/],
      [row({ legacy_id: null, class_name: "없는 반" }), /class_not_active/],
    ] as const) {
      await expectRejected(db, call, message, [
        exam,
        JSON.stringify([row({ legacy_id: "WP-TEST-2", name: "앞줄" }), bad]),
      ]);
    }
    expect(await count()).toBe(before);
  });
});

it("미승인 계정은 성적을 읽거나 저장할 수 없다", async () => {
  const student = await addStudent("비공개", "Starter1");
  await start("Starter1", ["writing"]);
  await score(student, { writing: "80" });
  const card_id = await cardId(student);
  await setClaims(db, STRANGER);
  for (const table of [
    "exams",
    "exam_class_list",
    "report_card_list",
    "report_card_subjects",
    "exam_averages",
    "award_result_list",
  ]) {
    expect(await rows(`select 1 from ${table}`), table).toEqual([]);
  }
  await expectRejected(db, "select save_report_cells($1)", /stale_data/, [
    JSON.stringify([{ card_id, field: "score.writing", value: "1", expected: "80" }]),
  ]);
  await expectRejected(
    db,
    `insert into exams (term_id, kind, report_title, output_month)
     values (gen_random_uuid(), 'midterm', 'x', '2026-10-01')`,
    /row-level security/,
  );
});
