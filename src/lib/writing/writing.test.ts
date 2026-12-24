import { describe, expect, it } from "vitest";
import { readDocx } from "./docx";
import { checkQuestions, drawQuestions, quotas, replaceQuestion, type Question } from "./paper";
import { AS_WRITTEN, checkDraft, parseRequest, toDraft } from "./request";
import { leaksAnswer, parseSentences, sentenceIssues, type Sentence } from "./sentences";
import { parseRange, rangeLabel, rangeProblem, sortUnits } from "./units";

// 이름과 문장은 모두 지어낸 것이다.
const UNITS = ["1-1", "1-2", "1-3", "1-4", "2-1"];
const makeBank = (units = UNITS): Sentence[] =>
  units.flatMap((unit) =>
    Array.from({ length: 20 }, (_, index) => ({
      id: `${unit}/${index + 1}`,
      unit,
      sort_no: index + 1,
      korean: `가상 문제 ${unit} 단원 ${index + 1}이다.`,
      english: `Fake answer ${unit} number ${index + 1}.`,
      excluded: false,
      updated_at: "",
    })),
  );
const toQuestions = (sentences: Sentence[]): Question[] =>
  sentences.map(({ id, unit, korean, english }) => ({ sentence_id: id, unit, korean, english }));
const draw = (units: string[], bank = makeBank()) => {
  const result = drawQuestions(units, bank);
  if (!result.ok) throw new Error(result.reason);
  return result.sentences;
};
const countBy = (sentences: Sentence[]) =>
  Object.fromEntries(
    sortUnits(sentences.map((item) => item.unit)).map((unit) => [
      unit,
      sentences.filter((item) => item.unit === unit).length,
    ]),
  );

describe("시험 범위", () => {
  it.each([
    ["1-1.2", ["1-1", "1-2"], "E1-1,2"],
    ["1-1", ["1-1"], "E1-1"],
    ["3-1,3-2", ["3-1", "3-2"], "E3-1,2"],
    ["3-1,2", ["3-1", "3-2"], "E3-1,2"],
    ["4-6 / 5-1", ["4-6", "5-1"], "E4-6,5-1"],
    ["4-6, 5-1", ["4-6", "5-1"], "E4-6,5-1"],
    ["2-4,5", ["2-4", "2-5"], "E2-4,5"],
    ["3-6,4-1", ["3-6", "4-1"], "E3-6,4-1"],
    ["3-4,5,6", ["3-4", "3-5", "3-6"], "E3-4,5,6"],
  ])("%s", (text, units, label) => {
    expect(parseRange(text)).toEqual(units);
    expect(rangeLabel(units)).toBe(label);
  });

  it.each(["SU1-3,4,5", "1", "1-1~3", "1-1,,2", "3-1 3-2", "1-1,", "unit 1-1", ""])(
    "%s는 추측하지 않는다",
    (text) => expect(parseRange(text)).toBeNull(),
  );

  it("없는 단원, 겹친 단원, 5개 이상은 이유를 알려준다", () => {
    expect(rangeProblem("1-1,2", UNITS)).toBeNull();
    expect(rangeProblem("1-3,7", UNITS)).toContain("1-7 단원이 없습니다");
    expect(rangeProblem("1-1,1", UNITS)).toContain("두 번");
    expect(rangeProblem("1-1,2,3,4,2-1", UNITS)).toContain("4개까지");
    expect(rangeProblem(" ", UNITS)).toContain("없습니다");
  });

  it("단원은 숫자 순서로 놓는다", () => {
    expect(sortUnits(["2-1", "1-10", "1-2", "1-2"])).toEqual(["1-2", "1-10", "2-1"]);
  });
});

describe("문장 원자료", () => {
  const parse = (...lines: (string | { text: string; listed: boolean })[]) =>
    parseSentences(
      lines.map((line) => (typeof line === "string" ? { text: line, listed: false } : line)),
    );

  it("번호와 '-'가 있거나 없어도 문제와 정답을 짝짓는다", () => {
    const { sentences } = parse(
      "Alpha 1-1",
      "1. 하늘이 파랗다.",
      "- The sky is blue. ",
      "",
      "2.구름이 하얗다.",
      { text: "The cloud is white.", listed: true },
      "3바람이 분다.",
      "– The wind blows.",
      "alpha 1-2",
      { text: "달이 밝다.", listed: true },
      "-The moon is bright.",
      { text: "2월 3일이다.", listed: true },
      "It is February 3rd.",
    );
    expect(sentences.map((s) => [s.unit, s.korean, s.english, s.note])).toEqual([
      ["1-1", "하늘이 파랗다.", "The sky is blue.", null],
      ["1-1", "구름이 하얗다.", "The cloud is white.", null],
      ["1-1", "바람이 분다.", "The wind blows.", null],
      ["1-2", "달이 밝다.", "The moon is bright.", null],
      ["1-2", "2월 3일이다.", "It is February 3rd.", null],
    ]);
  });

  it("짝이 없는 줄, 숫자만 있는 문제, 알 수 없는 줄을 버리지 않고 알려준다", () => {
    const { sentences, skipped, notes } = parse(
      "머리말",
      "Alpha 1-1",
      "1. 정답 없는 문제다.",
      "2. 5+1=6",
      "Five plus one equals six.",
      "[",
      "The lonely answer.",
      "9. 번호가 어긋난 문제다.",
      "- The number is wrong.",
      "번호 없는 문제다.",
      "- No number here.",
    );
    expect(sentences.map((s) => [s.korean, s.english, s.note])).toEqual([
      ["정답 없는 문제다.", "", null],
      ["5+1=6", "Five plus one equals six.", null],
      ["", "The lonely answer.", null],
      ["번호가 어긋난 문제다.", "The number is wrong.", "파일의 번호는 9번입니다"],
      ["번호 없는 문제다.", "No number here.", "문제 번호가 없습니다"],
    ]);
    expect(skipped.map((s) => s.text)).toEqual(["머리말", "["]);
    expect(notes).toEqual(["1-1 단원은 5문장입니다. 20문장이어야 합니다."]);
  });

  it("덜 끝난 정답과 빠진 문장부호를 찾는다", () => {
    const issues = (korean: string, english: string) => sentenceIssues({ korean, english });
    expect(issues("그 새들은 원한다.", "The birds want.")[0]).toContain("덜 끝난");
    expect(issues("새가 난다.", "The bird flies.")).toEqual([]);
    expect(issues("정말 큰 새구나!", "What a big bird it is!")).toEqual([]);
    expect(issues("새가 난다", "the bird flies")).toHaveLength(3);
    expect(issues("새가 난다.", "")).toEqual(["영어 정답이 없습니다"]);
  });

  it("이름은 영어여도 내고, 정답에 쓸 표현이 그대로 있으면 뺀다", () => {
    const leaks = (korean: string, english = "Kim will sing a song.") =>
      leaksAnswer(korean, english);
    expect(leaks("Kim은 노래한다.")).toBe(false);
    expect(leaks("Kim은 노래할 것이다. (will)")).toBe(false);
    expect(leaks("그는 노래할 것이다. (Kim)")).toBe(false);
    for (const hint of ["will", "be going to", "be able to", "have", "Will / be going to"]) {
      expect(leaks(`그는 노래할 것이다. (${hint})`)).toBe(false);
    }
    expect(leaks("비가 올 때 그는 노래한다. (when을 뒤에 쓰기)")).toBe(false);
    expect(leaks("비가 온다.")).toBe(false);
    // 정답에 쓸 낱말이 보인다.
    expect(leaks("그는 노래할 것이다. (sing a song)")).toBe(true);
    expect(leaks("Kim은 song을 부른다.")).toBe(true);
    // 정답에 없는 영어는 답을 알려주지 않는다.
    expect(leaks("그는 mp3를 듣는다.")).toBe(false);
  });

  it("압축된 docx에서 문단을 읽는다", async () => {
    const xml =
      '<w:body><w:p><w:r><w:t>Alpha 1-1</w:t></w:r></w:p><w:p w:id="1"><w:pPr><w:numPr></w:numPr></w:pPr><w:r><w:t xml:space="preserve">별과 </w:t></w:r><w:r><w:t>달 &amp; 해</w:t></w:r></w:p></w:body>';
    expect(await readDocx(await zip("word/document.xml", xml))).toEqual([
      { text: "Alpha 1-1", listed: false },
      { text: "별과 달 & 해", listed: true },
    ]);
    await expect(readDocx(new ArrayBuffer(100))).rejects.toThrow("not_docx");
  });
});

describe("요청 글", () => {
  const TEXT = `시험범위입니다~

<starter3> 2명
가상하나 1-1.2
가상두리 1-1,2

<Beginner 1>3명
가상세찌 1-3
가상네찌 SU1-3,4
-----
리딩: 알파리딩 1-C U1~7

<STARTER 3> 2명
가상하나 1-1,2
가상두리 1-1,1-2

<Pre-inter3>
가상다섯  1-3 / 2-1
WWP level1 unit7-12
Alpha reading 2-b unit1-4
듣기 빠르게2
리딩그라피 unit 1-18
이건 무슨 줄이지`;
  const classes = [
    { id: "s3", name: "Starter3" },
    { id: "b1", name: "Beginner1" },
    { id: "p3", name: "Pre-Inter3" },
  ];
  const student = (id: string, name: string, classId: string) => ({
    id,
    name,
    status: "enrolled",
    regular_class_id: classId,
    regular_class_name: classes.find((item) => item.id === classId)!.name,
  });
  const roster = [
    student("1", "가상하나", "s3"),
    student("2", "가상두리", "s3"),
    student("3", "가상세찌", "p3"),
    student("4", "가상네찌", "b1"),
    student("5", "가상다섯", "p3"),
  ];

  it("반, 학생, 범위를 읽고 다른 시험 범위는 따로 모은다", () => {
    const parsed = parseRequest(TEXT);
    expect(parsed.classes.map((c) => [c.name, c.headcount, c.students.length])).toEqual([
      ["starter3", 2, 2],
      ["Beginner 1", 3, 2],
      ["Pre-inter3", null, 1],
    ]);
    expect(parsed.classes[1].reading).toEqual(["리딩: 알파리딩 1-C U1~7"]);
    expect(parsed.classes[2].reading).toEqual([
      "WWP level1 unit7-12",
      "Alpha reading 2-b unit1-4",
      "듣기 빠르게2",
      "리딩그라피 unit 1-18",
    ]);
    expect(parsed.repeated).toEqual(["STARTER 3"]);
    expect(parsed.unclear.map((item) => item.text)).toEqual(["이건 무슨 줄이지"]);
  });

  it("명단과 다르거나 이해할 수 없는 것만 확인 표시를 한다", () => {
    const draft = toDraft(parseRequest(TEXT).classes, classes, roster);
    const issues = checkDraft(draft, roster, UNITS);
    expect(draft[0]).toMatchObject({
      classId: "s3",
      students: [{ studentId: "1" }, { studentId: "2" }],
    });
    expect([...issues.classes.values()]).toEqual([]);
    // 가상세찌는 명단에서 다른 반이지만 한 명뿐이라 그 학생으로 잇는다.
    expect(draft[1].students[0].studentId).toBe("3");
    expect([...issues.students.values()]).toEqual([["범위 표기를 이해할 수 없습니다"]]);
  });

  it("다른 반에 같은 이름이 여럿이거나 퇴원한 학생이면 고르게 한다", () => {
    const many = [
      ...roster,
      student("6", "가상다섯", "s3"),
      { ...student("7", "가상퇴원", "b1"), status: "withdrawn" },
    ];
    const text = "<Beginner1>\n가상다섯 1-1\n가상퇴원 1-1";
    const draft = toDraft(parseRequest(text).classes, classes, many);
    expect(draft[0].students.map((item) => item.studentId)).toEqual([null, null]);
    expect([...checkDraft(draft, many, UNITS).students.values()]).toEqual([
      ["같은 이름이 여러 명입니다 (Pre-Inter3, Starter3)"],
      ["퇴원한 학생입니다"],
    ]);
  });

  it("예전 반 이름은 지금 반으로 읽는다", () => {
    const [item] = toDraft(
      parseRequest("<Pre-Inter4>\n모르는이 1-1").classes,
      [...classes, { id: "i2", name: "Inter2" }],
      roster,
    );
    expect(item.classId).toBe("i2");
  });

  it("한 반의 학생 대부분이 명단에서 다른 반이면 명단의 반으로 바꾸고 알린다", () => {
    const many = [...roster, student("8", "가상여섯", "b1"), student("9", "가상일곱", "b1")];
    const text =
      "<Starter3>\n가상네찌 1-1\n가상여섯 1-1\n가상하나 1-1\n" +
      "<Beginner1>\n가상세찌 1-1\n가상다섯 1-1\n" +
      "<Pre-inter3>\n가상두리 1-1\n" +
      "<Beginner9>\n가상일곱 1-1";
    const draft = toDraft(parseRequest(text).classes, classes, many);
    expect(draft.map((item) => [item.classId, item.mismatch])).toEqual([
      ["b1", { written: "s3", roster: "b1" }],
      ["p3", { written: "b1", roster: "p3" }],
      ["s3", { written: "p3", roster: "s3" }],
      ["b1", { written: null, roster: "b1" }],
    ]);
    // 서로 자리만 바뀐 반은 같은 반이 두 번 있는 것으로 보지 않는다.
    expect(checkDraft(draft.slice(0, 3), many, UNITS).classes.size).toBe(0);
    expect(draft[0].students.map((item) => item.studentId)).toEqual(["4", "8", "1"]);
  });

  it("절반 이하만 다른 반이거나 그 반에도 있는 이름이면 요청 글의 반을 쓴다", () => {
    const half = toDraft(
      parseRequest("<Starter3>\n가상하나 1-1\n가상네찌 1-1").classes,
      classes,
      roster,
    );
    expect(half[0]).toMatchObject({ classId: "s3", mismatch: null });
    const sameNames = [...roster, student("10", "가상하나", "b1"), student("11", "가상두리", "b1")];
    const both = toDraft(
      parseRequest("<Starter3>\n가상하나 1-1\n가상두리 1-1").classes,
      classes,
      sameNames,
    );
    expect(both[0]).toMatchObject({
      classId: "s3",
      mismatch: null,
      students: [{ studentId: "1" }, { studentId: "2" }],
    });
  });

  it("같은 반이 다른 내용으로 두 번 있거나 없는 반이면 고르게 한다", () => {
    const text = "<starter3>\n가상하나 1-1\n<Starter 3>\n가상하나 1-2\n<없는반>\n모르는이 1-1";
    const draft = toDraft(parseRequest(text).classes, classes, roster);
    const issues = checkDraft(draft, roster, UNITS);
    expect(issues.classes.get(draft[1].key)![0]).toContain("두 번");
    expect(issues.classes.get(draft[2].key)![0]).toContain("반 목록에 없는");
    expect(issues.students.get(draft[1].students[0].key)).toEqual(["같은 학생이 두 번 있습니다"]);
    expect(issues.students.get(draft[2].students[0].key)![0]).toContain("명단에 없는");
  });

  it("적힌 이름 그대로 쓰기로 정하면 통과하고, 이미 있는 학생은 그대로 둔다", () => {
    const [item] = toDraft(
      parseRequest("<새반>\n모르는이 1-1\n가상하나 1-9").classes,
      classes,
      roster,
    );
    item.classId = AS_WRITTEN;
    item.students[0].studentId = AS_WRITTEN;
    item.students[1].studentId = "1";
    const issues = checkDraft([item], roster, UNITS, new Set(["1"]));
    expect(issues.classes.size + issues.students.size).toBe(0);
    expect([...issues.kept]).toEqual([item.students[1].key]);
  });
});

describe("출제", () => {
  it.each([
    [["1-3"], { "1-2": 5, "1-3": 20 }],
    [["2-1"], { "1-4": 5, "2-1": 20 }],
    [["1-1"], { "1-1": 20, "1-2": 5 }],
    [["1-1", "1-2"], { "1-1": 12, "1-2": 13 }],
    [["1-2", "1-1"], { "1-1": 13, "1-2": 12 }],
    [["1-1", "1-2", "1-3"], { "1-1": 8, "1-2": 8, "1-3": 9 }],
    [["1-1", "1-2", "1-3", "1-4"], { "1-1": 6, "1-2": 6, "1-3": 6, "1-4": 7 }],
  ])("%j 범위의 배분을 지킨다", (units, expected) => {
    for (let round = 0; round < 20; round += 1) {
      const picked = draw(units);
      expect(countBy(picked)).toEqual(expected);
      expect(new Set(picked.map((item) => item.korean)).size).toBe(25);
      expect(checkQuestions(units, toQuestions(picked), makeBank())).toEqual({
        errors: [],
        changed: [],
      });
    }
  });

  it("학생마다 따로 뽑고 순서를 섞는다", () => {
    const ids = () => draw(["1-1", "1-2"]).map((item) => item.id);
    expect(ids()).not.toEqual(ids());
    const units = draw(["1-1", "1-2"]).map((item) => item.unit);
    expect(units).not.toEqual([...units].sort());
  });

  it("출제 제외 때문에 배분을 못 지키면 채우지 않고 이유를 알려준다", () => {
    const bank = makeBank();
    bank.find((item) => item.unit === "1-3")!.excluded = true;
    expect(drawQuestions(["1-3"], bank)).toEqual({
      ok: false,
      reason: "1-3 단원에서 20문항이 필요한데 낼 수 있는 문장이 19개입니다 (출제 제외 1개).",
    });
    const picked = draw(["1-2", "1-3"], bank);
    expect(picked.some((item) => item.excluded)).toBe(false);
  });

  it("단원이 달라도 같은 한국어 문제는 한 번만 낸다", () => {
    const bank = makeBank();
    for (let i = 0; i < 7; i += 1) bank[20 + i].korean = bank[i].korean.replace(".", "");
    for (let round = 0; round < 50; round += 1) {
      const picked = draw(["1-1", "1-2"], bank);
      expect(checkQuestions(["1-1", "1-2"], toQuestions(picked), bank).errors).toEqual([]);
    }
    for (let i = 0; i < 20; i += 1) bank[20 + i].korean = bank[i].korean;
    expect(drawQuestions(["1-1", "1-2"], bank).ok).toBe(false);
  });

  it("단원이 하나뿐이거나 범위가 5개면 규칙이 없다", () => {
    expect(quotas(["1-1"], ["1-1"])).toBeNull();
    expect(quotas(UNITS, UNITS)).toBeNull();
  });

  it("검증에서 개수, 배분, 중복, 정답 노출, 원자료와 다른 문장을 찾는다", () => {
    const bank = makeBank();
    const good = toQuestions(draw(["1-1", "1-2"]));
    const check = (questions: Question[]) => checkQuestions(["1-1", "1-2"], questions, bank);
    expect(check(good.slice(1)).errors[0]).toContain("24문항");
    expect(check([good[1], ...good.slice(1)]).errors.join()).toContain(
      "같은 문제가 두 번 나옵니다: 2번",
    );
    expect(check([{ ...good[0], unit: "2-1" }, ...good.slice(1)]).errors.join()).toContain(
      "범위 밖",
    );
    expect(
      check([{ ...good[0], korean: `정답은 ${good[3].english}` }, ...good.slice(1)]).errors.join(),
    ).toContain("영어 정답이 들어 있습니다: 1번");
    expect(check([good[0], { ...good[1], english: "Old." }, ...good.slice(2)])).toEqual({
      errors: [],
      changed: [2],
    });
  });

  it("한 문항만 같은 단원의 안 쓴 문장으로 바꾸고 배분을 지킨다", () => {
    const bank = makeBank();
    const questions = toQuestions(draw(["1-1", "1-2"], bank));
    const next = replaceQuestion(questions, 0, bank)!;
    expect(next[0]).not.toBe(questions[0].sentence_id);
    expect(next.slice(1)).toEqual(questions.slice(1).map((item) => item.sentence_id));
    expect(next[0]).toMatch(new RegExp(`^${questions[0].unit}/`));
    expect(new Set(next).size).toBe(25);
    // 단원 전체를 쓰는 범위에서는 바꿀 문장이 없다.
    const whole = toQuestions(draw(["1-3"], bank));
    expect(
      replaceQuestion(
        whole,
        whole.findIndex((q) => q.unit === "1-3"),
        bank,
      ),
    ).toBeNull();
  });
});

/** 파일 하나가 든 zip. */
async function zip(name: string, content: string): Promise<ArrayBuffer> {
  const bytes = new TextEncoder().encode(content);
  const packed = new Uint8Array(
    await new Response(
      new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw")),
    ).arrayBuffer(),
  );
  const path = new TextEncoder().encode(name);
  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true);
  local.setUint16(26, path.length, true);
  const central = new DataView(new ArrayBuffer(46));
  central.setUint32(0, 0x02014b50, true);
  central.setUint16(10, 8, true);
  central.setUint32(20, packed.length, true);
  central.setUint16(28, path.length, true);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(10, 1, true);
  end.setUint32(16, 30 + path.length + packed.length, true);
  return new Blob([local, path, packed, central, path, end]).arrayBuffer();
}
