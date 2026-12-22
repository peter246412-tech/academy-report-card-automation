import { describe, expect, it } from "vitest";
import { checkRoster, parseRoster } from "./roster";

const classes = [{ id: "b1", name: "Beginner1", days: "월수", time_slot: "3:30-5:00" }];

describe("parseRoster", () => {
  it("탭과 | 구분을 읽고 머리글과 빈 줄은 건너뛴다", () => {
    const text = [
      "요일\t시간\t반 이름\t학생 이름",
      "월수\t3:30-5:00\tBeginner1\t 김가상 ",
      "",
      "\t\t\t",
      "| 화목 | 3:30-5:00 | Beginner2 | 이예시 |",
    ].join("\r\n");
    expect(parseRoster(text)).toEqual([
      { line: 2, days: "월수", timeSlot: "3:30-5:00", className: "Beginner1", name: "김가상" },
      { line: 5, days: "화목", timeSlot: "3:30-5:00", className: "Beginner2", name: "이예시" },
    ]);
  });

  it("자모가 분리된 한글을 합친다", () => {
    expect(parseRoster(`월수\t\tBeginner1\t${"김가상".normalize("NFD")}`)[0].name).toBe("김가상");
  });
});

describe("checkRoster", () => {
  const check = (text: string, students: Parameters<typeof checkRoster>[2] = []) =>
    checkRoster(parseRoster(text), classes, students);

  it("표기가 조금 다른 반도 같은 반으로 찾는다", () => {
    const [entry] = check("월수\t3:30 ~ 5:00\tbeginner 1\t김가상");
    expect(entry).toMatchObject({ classId: "b1", error: null, warnings: [], selected: true });
  });

  it("없는 반과 빠진 이름은 등록할 수 없다", () => {
    const entries = check("월수\t\tInter9\t김가상\n월수\t\tBeginner1\t");
    expect(entries.map((e) => [e.error, e.selected])).toEqual([
      ["없는 반입니다", false],
      ["학생 이름이 없습니다", false],
    ]);
  });

  it("동명이인일 수 있으면 자동으로 고르지 않는다", () => {
    const existing = [{ name: "김가상", status: "withdrawn", regular_class_name: null }];
    const [one] = check("월수\t\tBeginner1\t김가상", existing);
    expect(one).toMatchObject({ error: null, selected: false });
    expect(one.warnings).toEqual(["같은 이름의 학생이 있습니다 (반 없음)"]);

    const twins = check("월수\t\tBeginner1\t이예시\n월수\t\tBeginner1\t이예시");
    expect(twins.map((e) => e.selected)).toEqual([false, false]);
  });

  it("시간표가 다르면 알리기만 한다", () => {
    const [entry] = check("화목\t3:30-5:00\tBeginner1\t김가상");
    expect(entry.selected).toBe(true);
    expect(entry.warnings).toEqual(["반 시간표와 다릅니다 (월수 3:30-5:00)"]);
  });
});
