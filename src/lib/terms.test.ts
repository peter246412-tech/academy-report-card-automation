import { describe, expect, it } from "vitest";
import { nextTerm, resolveTerm, sortTerms, termLabel, withTerm, type Term } from "./terms";

function term(id: string, year: number, quarter: number, status: Term["status"]): Term {
  return { id, year, quarter, status, startDate: "", endDate: "" };
}

const q1 = term("q1", 2026, 1, "locked");
const q2 = term("q2", 2026, 2, "open");
const nextQ1 = term("next-q1", 2027, 1, "locked");

describe("resolveTerm", () => {
  it("주소에 지정한 분기를 고른다", () => {
    expect(resolveTerm([q1, q2], "q1")).toBe(q1);
  });

  it("지정이 없거나 없는 분기면 오늘이 속한 분기를 고른다", () => {
    expect(resolveTerm([q1, q2, nextQ1], null, "2026-06-30")).toBe(q1);
    expect(resolveTerm([q1, q2, nextQ1], "unknown", "2026-07-01")).toBe(q2);
    expect(resolveTerm([q1, q2, nextQ1], null, "2027-01-01")).toBe(nextQ1);
  });

  it("오늘이 속한 분기를 아직 열지 않았으면 열려 있는 최신 분기를 고른다", () => {
    expect(resolveTerm([q1, q2], null, "2027-01-05")).toBe(q2);
  });

  it("그것도 없으면 가장 최근 분기를 고른다", () => {
    expect(resolveTerm([q1, nextQ1], null, "2027-07-01")).toBe(nextQ1);
  });

  it("분기가 없으면 null이다", () => {
    expect(resolveTerm([], "q1")).toBeNull();
  });
});

it("연도와 분기 최신순으로 정렬한다", () => {
  expect(sortTerms([q1, nextQ1, q2]).map((t) => t.id)).toEqual(["next-q1", "q2", "q1"]);
});

it("다음 분기의 기간을 제안하고 해를 넘긴다", () => {
  expect(nextTerm([q1, q2], "2026-12-22")).toEqual({
    year: 2027,
    quarter: 1,
    startDate: "2027-01-01",
    endDate: "2027-06-30",
  });
  expect(nextTerm([q1], "2026-12-22")).toEqual({
    year: 2026,
    quarter: 2,
    startDate: "2026-07-01",
    endDate: "2026-12-31",
  });
  expect(nextTerm([], "2026-05-01")).toMatchObject({ year: 2026, quarter: 1 });
  expect(nextTerm([], "2026-09-01")).toMatchObject({ year: 2026, quarter: 2 });
});

it("분기 이름과 주소를 만든다", () => {
  expect(termLabel(q2)).toBe("2026년 2분기");
  expect(withTerm("/students", "q1")).toBe("/students?term=q1");
  expect(withTerm("/students", null)).toBe("/students");
});
