import { describe, expect, it } from "vitest";
import { nextTerm, resolveTerm, sortTerms, termLabel, withTerm, type Term } from "./terms";

function term(id: string, year: number, quarter: number, status: Term["status"]): Term {
  return { id, year, quarter, status, startDate: "", endDate: "" };
}

const q3 = term("q3", 2026, 3, "locked");
const q4 = term("q4", 2026, 4, "open");
const nextQ1 = term("next-q1", 2027, 1, "locked");

describe("resolveTerm", () => {
  it("주소에 지정한 분기를 고른다", () => {
    expect(resolveTerm([q3, q4], "q3")).toBe(q3);
  });

  it("지정이 없거나 없는 분기면 열려 있는 최신 분기를 고른다", () => {
    expect(resolveTerm([q3, q4, nextQ1], null)).toBe(q4);
    expect(resolveTerm([q3, q4, nextQ1], "unknown")).toBe(q4);
  });

  it("모두 잠겨 있으면 가장 최근 분기를 고른다", () => {
    expect(resolveTerm([q3, nextQ1], null)).toBe(nextQ1);
  });

  it("분기가 없으면 null이다", () => {
    expect(resolveTerm([], "q3")).toBeNull();
  });
});

it("연도와 분기 최신순으로 정렬한다", () => {
  expect(sortTerms([q3, nextQ1, q4]).map((t) => t.id)).toEqual(["next-q1", "q4", "q3"]);
});

it("다음 분기의 기간을 제안하고 해를 넘긴다", () => {
  expect(nextTerm([q3, q4], "2026-12-22")).toEqual({
    year: 2027,
    quarter: 1,
    startDate: "2027-01-01",
    endDate: "2027-03-31",
  });
  expect(nextTerm([q3], "2026-12-22")).toMatchObject({ year: 2026, quarter: 4 });
  expect(nextTerm([], "2026-05-01")).toMatchObject({ year: 2026, quarter: 2 });
});

it("분기 이름과 주소를 만든다", () => {
  expect(termLabel(q4)).toBe("2026년 4분기");
  expect(withTerm("/students", "q3")).toBe("/students?term=q3");
  expect(withTerm("/students", null)).toBe("/students");
});
