import { expect, test } from "vitest";
import { drawQuestions, type Question } from "./paper";
import type { Sentence } from "./sentences";
import { pairs, reviewTest } from "./sheets";

// 이름과 문장은 모두 지어낸 것이다.
const bank: Sentence[] = ["1-1", "1-2"].flatMap((unit) =>
  Array.from({ length: 20 }, (_, index) => ({
    id: `${unit}/${index}`,
    unit,
    sort_no: index + 1,
    korean: `가상 문제 ${unit} ${index}이다.`,
    english: `Fake ${unit} number ${index}.`,
    excluded: false,
    updated_at: "",
  })),
);
const questions = (units: string[]): Question[] => {
  const draw = drawQuestions(units, bank);
  if (!draw.ok) throw new Error(draw.reason);
  return draw.sentences.map(({ id, unit, korean, english }) => ({
    sentence_id: id,
    unit,
    korean,
    english,
  }));
};
const student = (name: string, list: Question[] | null = questions(["1-1", "1-2"])) => ({
  id: name,
  student_name: name,
  units: ["1-1", "1-2"],
  questions: list,
  updated_at: "",
});

test("넣은 반과 학생 순서를 지키고, 문제가 있는 학생만 이유와 함께 뺀다", () => {
  const broken = questions(["1-1", "1-2"]);
  broken[3] = broken[4];
  const { ready, blocked } = reviewTest(
    [
      { id: "b", class_name: "나반", students: [student("하늘"), student("가람", null)] },
      { id: "a", class_name: "가반", students: [student("바다", broken), student("구름")] },
    ],
    bank,
  );
  expect(ready.map((item) => [item.className, item.name, item.range])).toEqual([
    ["나반", "하늘", "E1-1,2"],
    ["가반", "구름", "E1-1,2"],
  ]);
  expect(blocked.map((item) => item.name)).toEqual(["가람", "바다"]);
  expect(blocked.every((item) => item.reason)).toBe(true);
});

test("출제한 뒤 문장 은행에서 고친 문장은 알리되 인쇄는 할 수 있다", () => {
  const list = questions(["1-1", "1-2"]);
  const edited = bank.map((item) =>
    item.id === list[6].sentence_id ? { ...item, english: "Edited." } : item,
  );
  const { ready, changed } = reviewTest(
    [{ id: "a", class_name: "가반", students: [student("하늘", list)] }],
    edited,
  );
  expect(ready).toHaveLength(1);
  expect(changed).toHaveLength(1);
  expect(changed[0].numbers).toContain("7");
});

test("채점지는 두 명씩 짝짓고 마지막 한 명은 혼자 남는다", () => {
  expect(pairs([1, 2, 3])).toEqual([[1, 2], [3]]);
});
