import { expect, test } from "vitest";
import { latinFace, splitRuns, uniqueFileNames } from "./text";

const korean = (code: number) => code < 0x3000 || (code >= 0xac00 && code <= 0xd7a3);
const read = (text: string, latin: Parameters<typeof splitRuns>[1]) =>
  splitRuns(text, latin, korean).map((run) => [text.slice(run.start, run.end), run.face]);

test("낱말과 글꼴이 바뀌는 곳에서 나눈다", () => {
  expect(read("Class: 가상반 A1", "helvetica")).toEqual([
    ["Class:", "helvetica"],
    ["가상반", "pretendard"],
    ["A1", "helvetica"],
  ]);
  expect(read("don’t 잘함(A)", "helvetica")).toEqual([
    ["don’t", "helvetica"],
    ["잘함", "pretendard"],
    ["(A)", "helvetica"],
  ]);
  expect(read("Alpha 시험", "pretendard")).toEqual([
    ["Alpha", "pretendard"],
    ["시험", "pretendard"],
  ]);
});

test("가진 글꼴로 쓸 수 없는 글자는 그림으로 넣는다", () => {
  expect(read("좋아요😀!", "helvetica")).toEqual([
    ["좋아요", "pretendard"],
    ["😀", "image"],
    ["!", "helvetica"],
  ]);
  expect(read("October 성적표", "times")).toEqual([
    ["October", "times"],
    ["성적표", "image"],
  ]);
  // 자모로 풀린 한글은 글꼴에 있어도 합쳐지지 않는다.
  expect(read("가".normalize("NFD"), "pretendard")[0][1]).toBe("image");
});

test("화면의 첫 글꼴로 영문 글꼴을 정한다", () => {
  expect(latinFace('Arial, Helvetica, "Pretendard Variable"')).toBe("helvetica");
  expect(latinFace('"Times New Roman", Times, serif')).toBe("times");
  expect(latinFace('"Pretendard Variable", Pretendard')).toBe("pretendard");
});

test("이름이 같은 학생도 파일이 하나씩 남는다", () => {
  expect(uniqueFileNames(["10월_박샘플", "10월_박샘플", "A/B"], "pdf")).toEqual([
    "10월_박샘플.pdf",
    "10월_박샘플 (2).pdf",
    "A-B.pdf",
  ]);
});
