import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, expectRejected, runFile, setClaims } from "./database";

const ADMIN = "00000000-0000-4000-8000-000000000000";
const TEACHER = "00000000-0000-4000-8000-000000000007";
const DESK = "00000000-0000-4000-8000-0000000000a2";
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
/** 이 성적표에 들어 있는 학생과 반. */
const members = async (where = "true") =>
  (
    await rows<{ who: string }>(
      `select class_name_snapshot || ' ' || student_name as who from report_card_list
       where exam_id = $1 and ${where} order by who`,
      [exam],
    )
  ).map((row) => row.who);
const setStatus = (student: string, to: string, from = "enrolled") =>
  db.query("select set_student_status($1, $2, $3, private.today())", [student, to, from]);
const move = async (student: string, from: string, to: string, kind = "regular") =>
  db.query("select assign_class($1, $2, $3, $4, private.today())", [
    student,
    kind,
    await classId(to, kind),
    await classId(from, kind),
  ]);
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
    questions: {
      card_id: string;
      name: string;
      choice: string | null;
      lacks: string[];
      extra: string[];
    }[];
    ranking: Ranking;
    unranked: { name: string; reason: string; scores: Record<string, unknown> }[];
  }>("select award_preview($1, $2, $3)", [exam, await classId(name), criteria]);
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
    from terms where quarter = 2`);
});
afterEach(async () => {
  await db.exec("rollback");
});

describe("성적표 자동 구성", () => {
  it("만들면 재원생이 반별로 저절로 들어간다. 휴원생과 반이 없는 학생은 빼고 그때 값을 남긴다", async () => {
    // 최보기는 휴원, 한미정은 반이 없다.
    expect(await members()).toEqual([
      "Beginner1 박샘플",
      "Beginner2 정연습",
      "Inter1 김가상",
      "Inter1 남궁시험",
      "Starter1 김가상",
      "Starter1 이예시",
    ]);
    expect(
      await rows(
        `select school_grade_snapshot, grammar_class_name_snapshot, vocab_book
         from report_card_list where exam_id = $1 and student_name = '박샘플'`,
        [exam],
      ),
    ).toEqual([
      { school_grade_snapshot: 3, grammar_class_name_snapshot: "B", vocab_book: "가상 단어 2" },
    ]);
    await expectRejected(
      db,
      `select save_exam(null, id, 'final', '제목', '', '2026-12-01', null) from terms where quarter = 2`,
      /exams_one_kind_per_term/,
    );
  });

  it("데스크실장이 뒤에 추가하거나 복귀시킨 학생도 들어가고, 반이 정해지면 들어간다", async () => {
    await setClaims(db, DESK);
    await addStudent("새학생", "Starter1", "A");
    const back = await value<string>("select id from students where name = '최보기'");
    await setStatus(back, "enrolled", "paused");
    const unassigned = await value<string>("select id from students where name = '한미정'");
    await db.query("select assign_class($1, 'regular', $2, null, private.today())", [
      unassigned,
      await classId("Inter1"),
    ]);
    expect(await members("student_name in ('새학생', '최보기', '한미정')")).toEqual([
      "Beginner1 최보기",
      "Inter1 한미정",
      "Starter1 새학생",
    ]);
    // 중간고사 성적표도 열린 분기라 함께 들어간다.
    expect(
      await value("select count(*)::int from report_card_list where student_name = '새학생'"),
    ).toBe(2);
    expect(await members("student_name = '새학생' and grammar_class_name_snapshot = 'A'")).toEqual([
      "Starter1 새학생",
    ]);
  });

  /** 학생들의 성적표에 적힌 반, 교재, 학년. */
  const info = (names: string[]) =>
    rows(
      `select student_name as name, class_name_snapshot as class, vocab_book as book,
         grammar_class_name_snapshot as grammar, school_grade_snapshot as grade
       from report_card_list where exam_id = $1 and student_name = any ($2) order by student_name`,
      [exam, `{${names.join(",")}}`],
    );
  const setGrade = (student: string, grade: number | null) =>
    db.query("update students set school_grade = $2 where id = $1", [student, grade]);

  it("점수를 넣은 뒤에도 학년과 반은 학생관리를 바로 따라가고 점수와 교재는 남는다", async () => {
    const blank = await addStudent("빈성적", "Starter1", "A");
    const scored = await addStudent("입력함", "Starter1", "A");
    await score(scored, { writing: "80", grammar: "70" });
    for (const student of [blank, scored]) {
      await move(student, "Starter1", "Inter1");
      await move(student, "A", "B", "grammar");
      await setGrade(student, 5);
    }
    expect(await info(["빈성적", "입력함"])).toEqual([
      { name: "빈성적", class: "Inter1", book: "가상 단어 4", grammar: "B", grade: 5 },
      { name: "입력함", class: "Inter1", book: "가상 단어 1", grammar: "B", grade: 5 },
    ]);
    expect(await averages()).toEqual({ "Inter1 writing": 80, "B grammar": 70 });
    await db.query("select assign_class($1, 'grammar', null, $2, private.today())", [
      scored,
      await classId("B", "grammar"),
    ]);
    await setGrade(scored, null);
    expect(await info(["입력함"])).toMatchObject([{ grammar: null, grade: null }]);
  });

  it("퇴원하면 빈 성적표는 사라지고, 입력한 점수는 시험 당시 반 평균에 남으며 되돌리면 돌아온다", async () => {
    const blank = await addStudent("빈성적", "Starter1", "A");
    const scored = await addStudent("입력함", "Starter1", "A");
    await score(scored, { writing: "80", grammar: "70" });
    const before = await info(["빈성적", "입력함"]);
    const undo = await value("select withdraw_students($1)", [`{${blank},${scored}}`]);
    expect(await info(["빈성적", "입력함"])).toMatchObject([
      { name: "입력함", class: "Starter1", grammar: "A" },
    ]);
    expect(await averages()).toEqual({ "Starter1 writing": 80, "A grammar": 70 });
    const count = "select entered_count from exam_class_list where exam_id = $1 and class_id = $2";
    expect(await value(count, [exam, await classId("Starter1")])).toBe(0);
    await db.query("select undo_withdraw($1)", [JSON.stringify(undo)]);
    expect(await info(["빈성적", "입력함"])).toEqual(before);
    expect(await value(count, [exam, await classId("Starter1")])).toBe(1);
  });

  it("반 이름을 바꾸면 작성 중인 성적표와 평균에 바로 나온다", async () => {
    const student = await addStudent("이름바뀜", "Starter1", "A");
    await score(student, { writing: "80", grammar: "70" });
    await db.query("update classes set name = 'Starter9' where name = 'Starter1'");
    await db.query("update classes set name = '금요 문법' where name = 'A'");
    expect(await info(["이름바뀜"])).toMatchObject([{ class: "Starter9", grammar: "금요 문법" }]);
    expect(await averages()).toEqual({ "Starter9 writing": 80, "금요 문법 grammar": 70 });
    expect(
      await value("select class_name_snapshot from exam_class_list where class_id = $1 limit 1", [
        await classId("Starter9"),
      ]),
    ).toBe("Starter9");
  });

  it("잠근 분기는 학생 이름만 따라가고 반, 학년, 반 이름은 시험 당시 그대로다", async () => {
    const student = await addStudent("지난생", "Starter1", "A");
    await score(student, { writing: "80", grammar: "70" });
    await db.query("select lock_term(id) from terms where quarter = 2");
    await move(student, "Starter1", "Inter1");
    await move(student, "A", "B", "grammar");
    await setGrade(student, 6);
    await db.query("update students set name = '고친이름' where id = $1", [student]);
    await db.query("update classes set name = 'Starter9' where name = 'Starter1'");
    await db.query("update classes set name = '금요 문법' where name = 'A'");
    const then = {
      name: "고친이름",
      class: "Starter1",
      book: "가상 단어 1",
      grammar: "A",
      grade: 3,
    };
    expect(await info(["고친이름"])).toEqual([then]);
    expect(await averages()).toEqual({ "Starter1 writing": 80, "A grammar": 70 });

    // 새 분기를 연 뒤 지난 분기의 잠금을 풀어도 지금 반으로 바뀌지 않는다.
    await db.query("select open_term(2027, 1, '2027-01-01', '2027-06-30')");
    await db.query("select unlock_term(id, '점수 정정') from terms where year = 2026 and quarter = 2");
    await setGrade(student, 4);
    await move(student, "Inter1", "Beginner1");
    expect(await info(["고친이름"])).toEqual([then]);
  });

  it("성적표에서는 학년과 문법반을 바꿀 수 없다", async () => {
    const student = await addStudent("그대로", "Starter1", "A");
    const card_id = await cardId(student);
    await save([
      { card_id, field: "school_grade", value: "6", expected: "3" },
      {
        card_id,
        field: "grammar_class",
        value: await classId("B", "grammar"),
        expected: await classId("A", "grammar"),
      },
      { card_id, field: "vocab_book", value: "고친 교재", expected: "가상 단어 1" },
    ]);
    expect(await info(["그대로"])).toEqual([
      { name: "그대로", class: "Starter1", book: "고친 교재", grammar: "A", grade: 3 },
    ]);
  });

  it("입력했다가 모두 지운 성적표는 다시 빈 성적표로 본다", async () => {
    const student = await addStudent("지운생", "Starter1");
    await score(student, { writing: "80" });
    await save([
      { card_id: await cardId(student), field: "score.writing", value: null, expected: "80" },
    ]);
    await move(student, "Starter1", "Inter1");
    expect(await members("student_name = '지운생'")).toEqual(["Inter1 지운생"]);
  });

  it("잠긴 분기의 성적표에는 새 학생이 들어가지 않는다", async () => {
    await db.query("select lock_term(id) from terms where quarter = 2");
    await addStudent("늦은생", "Starter1");
    expect(await members("student_name = '늦은생'")).toEqual([]);
  });

  it("명단에 없는 휴원생은 직접 넣을 수 있고, 다른 반에서 본 학생은 넣을 수 없다", async () => {
    const add = "select add_report_card($1, $2, $3)";
    const paused = await value<string>("select id from students where name = '최보기'");
    await db.query(add, [exam, await classId("Beginner1"), paused]);
    expect(await members("student_name = '최보기'")).toEqual(["Beginner1 최보기"]);
    await expectRejected(db, add, /student_in_other_class/, [
      exam,
      await classId("Inter1"),
      paused,
    ]);
  });
});

describe("칸 저장", () => {
  it("0점, 결시, 빈칸을 서로 다르게 저장한다", async () => {
    const [zero, absent, blank] = [
      await addStudent("영점", "Starter1"),
      await addStudent("결시", "Starter1"),
      await addStudent("빈칸", "Starter1"),
    ];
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
    await setClaims(db, TEACHER);
    await score(student, { writing: "80" });
    expect(
      await value("select updated_by_name from report_card_list where id = $1", [
        await cardId(student),
      ]),
    ).toBe("가상 선생님");
  });

  it("범위를 벗어난 점수와 없는 평가는 저장하지 않는다", async () => {
    const student = await addStudent("범위", "Starter1");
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

  it("Grammar는 정규반이 달라도 같은 문법반끼리 낸다", async () => {
    const a1 = await addStudent("에이하나", "Starter1", "A");
    const a2 = await addStudent("에이둘", "Beginner2", "A");
    const b1 = await addStudent("비하나", "Starter1", "B");
    const none = await addStudent("없음", "Starter1");
    await score(a1, { grammar: "70" });
    await score(a2, { grammar: "91" });
    await score(b1, { grammar: "40" });
    await score(none, { grammar: "100" });
    expect(await averages()).toEqual({ "A grammar": 80.5, "B grammar": 40 });

    // 문법반을 옮기면 점수도 새 문법반의 평균에 들어간다.
    await move(a1, "A", "B", "grammar");
    expect(await averages()).toEqual({ "A grammar": 91, "B grammar": 55 });
  });

  it("점수나 결시를 넣은 학생 수를 센다. 빈칸은 미입력으로 세지 않는다", async () => {
    const student = await addStudent("넣은생", "Beginner2");
    const absent = await addStudent("결시생", "Beginner2");
    await score(student, { writing: "0" });
    await score(absent, { reading: "X" });
    expect(
      await rows(
        `select student_count, entered_count from exam_class_list
         where exam_id = $1 and class_name_snapshot = 'Beginner2'`,
        [exam],
      ),
    ).toEqual([{ student_count: 3, entered_count: 2 }]);
  });

  it("시험 후 퇴원한 학생은 넣고, 응시 안 함으로 둔 학생은 뺀다", async () => {
    const [left, removed, stay] = [
      await addStudent("퇴원", "Beginner2"),
      await addStudent("제외", "Beginner2"),
      await addStudent("재원", "Beginner2"),
    ];
    for (const [student, points] of [
      [left, "100"],
      [removed, "0"],
      [stay, "50"],
    ]) {
      await score(student, { writing: points, reading: points });
    }
    await setStatus(left, "withdrawn");
    const target = "select set_report_card_target($1, $2)";
    await db.query(target, [await cardId(removed), false]);
    expect(await averages()).toEqual({ "Beginner2 writing": 75, "Beginner2 reading": 75 });
    await expectRejected(db, target, /stale_data/, [await cardId(removed), false]);

    // 다시 응시로 바꾸면 입력했던 점수가 그대로 있다.
    await db.query(target, [await cardId(removed), true]);
    expect(await averages()).toEqual({ "Beginner2 writing": 50, "Beginner2 reading": 50 });
  });

  it("분기를 잠그면 평균이 고정되고 성적을 고칠 수 없다. 잠금을 풀면 다시 계산한다", async () => {
    const student = await addStudent("잠금", "Beginner2");
    await score(student, { writing: "80" });
    const card = await cardId(student);
    await db.query("select lock_term(id) from terms where quarter = 2");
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
    await expectRejected(db, "update exam_classes set is_removed = true", /term_locked/);
    await expectRejected(db, "update exams set report_title = 'x'", /term_locked/);
    await expectRejected(db, "update exam_average_snapshots set average = 1", /permission denied/);
    await expectRejected(
      db,
      `insert into award_results (exam_id, class_id, criteria, top_n, result)
       select exam_id, class_id, 'total', 1, '[]' from exam_classes limit 1`,
      /term_locked/,
    );

    await db.query("select unlock_term(id, '정정') from terms where quarter = 2");
    await db.query("select save_report_cells($1)", [change]);
    expect(await averages()).toEqual({ "Beginner2 writing": 90 });
    await db.query("select lock_term(id) from terms where quarter = 2");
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
    expect((await preview("Inter1", "reading")).ranking).toEqual([]);
  });

  it("다른 정규반 학생은 문법반이 같아도 섞지 않는다", async () => {
    await setup({ 가: { writing: "50", grammar: "50" } });
    const other = await addStudent("다른반", "Beginner2", "A");
    await score(other, { grammar: "100" });
    expect(places((await preview("Inter1", "grammar")).ranking)).toEqual(["1 가"]);
  });

  it("결시가 있거나 점수가 없는 학생은 묻지 않고 빼며, 미리 본 순위표와 다르면 확정하지 않는다", async () => {
    const students = await setup({
      가: { writing: "90", grammar: "90" },
      나: { writing: "100", grammar: "X" },
      다: {},
    });
    const before = await preview("Inter1");
    expect(before.questions).toEqual([]);
    expect(places(before.ranking)).toEqual(["1 가"]);
    expect(before.unranked).toMatchObject([
      { name: "나", reason: "absent", scores: { writing: 100, grammar: "X" } },
      { name: "다", reason: "blank", scores: {} },
    ]);
    await score(students.다, { writing: "100", grammar: "0" });
    await expectRejected(db, "select confirm_award($1, $2, 'total', 3, $3)", /stale_data/, [
      exam,
      await classId("Inter1"),
      JSON.stringify(before.ranking),
    ]);
    await confirm(3, (await preview("Inter1")).ranking);
    expect(await rows("select criteria, top_n, confirmed_by_name from award_result_list")).toEqual([
      { criteria: "total", top_n: 3, confirmed_by_name: "미리보기" },
    ]);
  });

  it("본 과목이 다른 학생은 제외할지 물어보고, 고른 대로 넣거나 뺀다", async () => {
    await setup({
      가: { writing: "90", grammar: "70" },
      나: { writing: "80", grammar: "80" },
      다: { writing: "95" },
      라: { writing: "50", grammar: "50", reading: "100" },
    });
    const asked = await preview("Inter1");
    expect(asked.questions).toMatchObject([
      { name: "다", choice: null, lacks: ["grammar"], extra: [] },
      { name: "라", choice: null, lacks: [], extra: ["reading"] },
    ]);
    expect(places(asked.ranking)).toEqual(["1 가", "1 나"]);
    expect(asked.unranked.map((item) => item.reason)).toEqual(["undecided", "undecided"]);
    await expectRejected(db, "select confirm_award($1, $2, 'total', 3, $3)", /award_undecided/, [
      exam,
      await classId("Inter1"),
      JSON.stringify(asked.ranking),
    ]);
    // 과목별 시상은 그 과목을 본 학생끼리라 묻지 않는다.
    const writing = await preview("Inter1", "writing");
    expect(writing.questions).toEqual([]);
    expect(places(writing.ranking)).toEqual(["1 다", "2 가", "3 나", "4 라"]);
    expect(places((await preview("Inter1", "reading")).ranking)).toEqual(["1 라"]);

    const choose = (index: number, choice: string) =>
      db.query("select set_award_choice($1, $2)", [asked.questions[index].card_id, choice]);
    await choose(0, "exclude");
    await choose(1, "include");
    const total = await preview("Inter1");
    expect(places(total.ranking)).toEqual(["1 라", "2 가", "2 나"]);
    expect(total.unranked).toMatchObject([{ name: "다", reason: "excluded" }]);
    await confirm(1, total.ranking);

    // 나중에 바꿀 수 있고, 총점과 평균에 같은 답을 쓴다.
    await choose(0, "include");
    expect(places((await preview("Inter1", "average")).ranking)).toEqual([
      "1 다",
      "2 가",
      "2 나",
      "4 라",
    ]);
    await expectRejected(db, "select set_award_choice($1, 'maybe')", /check constraint/, [
      asked.questions[0].card_id,
    ]);
  });

  it("시험 후 퇴원한 학생은 순위에서 빼고 따로 보여주며, 확정을 막지 않는다", async () => {
    const students = await setup({
      가: { writing: "80", grammar: "80" },
      나: { writing: "100", grammar: null },
    });
    await setStatus(students.나, "withdrawn");
    const after = await preview("Inter1");
    expect(after.questions).toEqual([]);
    expect(places(after.ranking)).toEqual(["1 가"]);
    expect(after.unranked).toMatchObject([
      { name: "나", reason: "withdrawn", scores: { writing: 100 } },
    ]);
    await confirm(1, after.ranking);
  });

  it("분기를 잠근 뒤에 퇴원한 학생은 그 분기의 순위표에 그대로 있다", async () => {
    const students = await setup({ 가: { writing: "80", grammar: "80" } });
    await db.query("select lock_term(id) from terms where quarter = 2");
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

describe("시상 화면", () => {
  it("정규반은 고른 기준으로, 문법반은 정규반이 달라도 Grammar 점수로 순위를 매긴다", async () => {
    const [one, two, three] = [
      await addStudent("하나", "Starter1", "A"),
      await addStudent("둘", "Beginner2", "A"),
      await addStudent("셋", "Beginner2", "A"),
    ];
    await score(one, { writing: "50", grammar: "90" });
    await score(two, { writing: "80", grammar: "70" });
    await score(three, { writing: "90", grammar: "X" });
    const all = await value<
      Record<string, { ranking: Ranking; unranked: { name: string; reason: string }[] }>
    >("select exam_award_previews($1, 'total')", [exam]);
    const grammar = await classId("A", "grammar");
    expect(places(all[await classId("Starter1")].ranking)).toEqual(["1 하나"]);
    expect(places(all[await classId("Beginner2")].ranking)).toEqual(["1 둘"]);
    expect(places(all[grammar].ranking)).toEqual(["1 하나", "2 둘"]);
    expect(all[grammar].unranked).toContainEqual(
      expect.objectContaining({ name: "셋", reason: "absent" }),
    );
    // 학생이 없는 반은 나오지 않는다.
    expect(Object.keys(all)).toHaveLength(
      await value<number>(
        `select count(distinct class_id)::int + count(distinct grammar_class_id)::int
         from report_cards where exam_id = $1`,
        [exam],
      ),
    );

    await db.query("select confirm_award($1, $2, 'grammar', 1, $3)", [
      exam,
      grammar,
      JSON.stringify(all[grammar].ranking),
    ]);
    expect(await value("select criteria from award_result_list where class_id = $1", [grammar])).toBe(
      "grammar",
    );
    await expectRejected(db, "select award_preview($1, $2, 'total')", /stale_data/, [exam, grammar]);
    await db.query("select delete_exam($1)", [exam]);
  });
});

describe("AI가 다듬은 코멘트 저장", () => {
  it("원문을 남기고, 그 사이 고친 과목은 건너뛴다", async () => {
    const student = await addStudent("코멘트", "Starter1");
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
      "select import_report_cards($1, $2, $3, '2026-10-01', $4)",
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
        JSON.stringify(imported),
        overwrite,
      ],
    );
  const read = () =>
    rows(
      `select student_id, class_name_snapshot, vocab_book, rating_homework, scores, comments
       from report_card_list where exam_id = $1 and student_name = '가져온학생'`,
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
    const call = "select import_report_cards($1, '[]', $2, '2026-10-01', false)";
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

describe("삭제", () => {
  const count = (table: string) => value<number>(`select count(*)::int from ${table}`);

  it("성적표를 통째로 지우면 점수와 시상까지 지워지고 학생은 남는다. 잠긴 분기는 지울 수 없다", async () => {
    const student = await addStudent("삭제생", "Starter1");
    await score(student, { writing: "80" });
    await db.query(
      "select confirm_award($1, $2, 'total', 1, award_preview($1, $2, 'total') -> 'ranking')",
      [exam, await classId("Starter1")],
    );
    await db.query("select lock_term(id) from terms where quarter = 2");
    await expectRejected(db, "select delete_exam($1)", /term_locked/, [exam]);
    await db.query("select unlock_term(id, '정정') from terms where quarter = 2");
    const students = await count("students");
    await db.query("select delete_exam($1)", [exam]);
    expect(await members()).toEqual([]);
    expect(await count("award_results")).toBe(0);
    expect(await count("report_card_subjects")).toBe(0);
    expect(await count("students")).toBe(students);
    await expectRejected(db, "select delete_exam($1)", /stale_data/, [exam]);
  });

  it("한 반만 지우면 새 학생이 와도 다시 생기지 않고, 되돌리면 지금 재원생으로 만든다", async () => {
    const args = [exam, await classId("Starter1")];
    await db.query("select delete_exam_class($1, $2)", args);
    await addStudent("나중생", "Starter1");
    expect(await members("class_name_snapshot = 'Starter1'")).toEqual([]);
    expect(await members("class_name_snapshot = 'Beginner1'")).toHaveLength(1);
    await expectRejected(db, "select delete_exam_class($1, $2)", /stale_data/, args);
    await db.query("select restore_exam_class($1, $2)", args);
    expect(await members("class_name_snapshot = 'Starter1'")).toEqual([
      "Starter1 김가상",
      "Starter1 나중생",
      "Starter1 이예시",
    ]);
  });

  it("기록이 없는 학생은 데스크실장도 지우고, 기록이 있으면 원장만 지운다", async () => {
    await setClaims(db, DESK);
    const fresh = await addStudent("잘못등록", "Starter1", "A");
    await db.query("select save_student_cell($1, 'mother_phone', '010-0000-0000', null)", [fresh]);
    const scored = await addStudent("기록있음", "Starter1");
    await db.query("select delete_student($1)", [fresh]);
    expect(
      await value("select count(*)::int from student_contacts where student_id = $1", [fresh]),
    ).toBe(0);
    expect(await members("student_name = '잘못등록'")).toEqual([]);

    await setClaims(db, ADMIN);
    await score(scored, { writing: "80" });
    await db.query(
      "select confirm_award($1, $2, 'total', 1, award_preview($1, $2, 'total') -> 'ranking')",
      [exam, await classId("Starter1")],
    );
    expect(await value("select student_records($1)", [scored])).toEqual({
      cards: 1,
      papers: 0,
      history: 0,
      locked: false,
    });
    await setClaims(db, DESK);
    await expectRejected(db, "select delete_student($1)", /student_records_admin_only/, [scored]);
    await setClaims(db, ADMIN);
    await db.query("select delete_student($1)", [scored]);
    expect(await members("student_name = '기록있음'")).toEqual([]);
    expect(await value("select result from award_results")).toEqual([]);
  });

  it("잠긴 분기에 기록이 있는 학생과 반은 지울 수 없다", async () => {
    const student = await addStudent("잠긴기록", "Beginner2");
    await score(student, { writing: "80" });
    await db.query("select lock_term(id) from terms where quarter = 2");
    await expectRejected(db, "select delete_student($1)", /student_in_locked_term/, [student]);
    await db.exec("reset role");
    await db.exec("update class_enrollments set end_date = private.today() where end_date is null");
    await db.exec("set local role authenticated");
    await expectRejected(db, "select delete_class($1)", /class_in_locked_term/, [
      await classId("Beginner2"),
    ]);
  });

  it("반은 학생을 옮긴 뒤에 지우고, 성적이 있으면 원장만 지운다", async () => {
    const student = await addStudent("옮길생", "Beginner2", "A");
    await score(student, { writing: "80", grammar: "70" });
    const target = await classId("Beginner2");
    await expectRejected(db, "select delete_class($1)", /class_has_students/, [target]);
    await db.exec("reset role");
    await db.exec("update class_enrollments set end_date = private.today() where end_date is null");
    await db.exec("set local role authenticated");
    await setClaims(db, DESK);
    await expectRejected(db, "select delete_class($1)", /class_records_admin_only/, [target]);
    await setClaims(db, ADMIN);
    // 문법반을 지우면 점수는 남고 문법반 평균만 사라진다.
    await db.query("select delete_class($1)", [await classId("A", "grammar")]);
    expect(await averages()).toEqual({ "Beginner2 writing": 80 });
    await db.query("select delete_class($1)", [target]);
    expect(await members("student_name = '옮길생'")).toEqual([]);
    expect(await value("select count(*)::int from students where id = $1", [student])).toBe(1);
  });

  it("비어 있는 분기만 지운다", async () => {
    await expectRejected(
      db,
      "select delete_term(id) from terms where quarter = 2",
      /term_has_records/,
    );
    const added = await value("select open_term(2027, 1, '2027-04-01', '2027-06-30')");
    await db.query("select delete_term($1)", [added]);
    expect(await count("terms where year = 2027")).toBe(0);
  });
});

it("미승인 계정은 성적을 읽거나 저장할 수 없다", async () => {
  const student = await addStudent("비공개", "Starter1");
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
