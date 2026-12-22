import { expect, it } from "vitest";
import { classNameKey, compareClasses, type ClassRow } from "./classes";
import { formatDate, todayInSeoul } from "./dates";

const row = (name: string, level_order: number | null, sort_no: number | null) =>
  ({ name, level_order, sort_no }) as ClassRow;

it("레벨 순서 다음 반 번호순으로 정렬한다", () => {
  const rows = [
    row("A", null, null),
    row("Inter1", 4, 1),
    row("Beginner10", 2, 10),
    row("Beginner2", 2, 2),
    row("Starter1", 1, 1),
  ];
  expect(rows.sort(compareClasses).map((r) => r.name)).toEqual([
    "Starter1",
    "Beginner2",
    "Beginner10",
    "Inter1",
    "A",
  ]);
});

it("공백, 하이픈, 대소문자 차이를 무시한다", () => {
  expect(classNameKey("Pre-Inter 1")).toBe(classNameKey("preinter1"));
});

it("날짜는 한국 시간으로 계산한다", () => {
  expect(todayInSeoul(new Date("2026-12-31T15:00:00Z"))).toBe("2027-01-01");
  expect(formatDate("2026-12-22")).toBe("2026. 12. 22.");
});
