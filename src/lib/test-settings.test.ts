import { describe, expect, it } from "vitest";
import { QUESTION_COUNTS, questionPoints, suggestWritten } from "./test-settings";

describe("시험지 설정", () => {
  it("배점은 문항 수마다 정해져 있고 합이 100점이다", () => {
    for (const count of QUESTION_COUNTS) {
      const points = questionPoints(count);
      expect(points).toHaveLength(count);
      expect(points.reduce((a, b) => a + b, 0)).toBe(100);
    }
    const thirty = questionPoints(30);
    expect([thirty[0], thirty[19], thirty[20], thirty[29]]).toEqual([3, 3, 4, 4]);
    const fifteen = questionPoints(15);
    expect([fifteen[0], fifteen[9], fifteen[10], fifteen[14]]).toEqual([6, 6, 8, 8]);
    expect(new Set(questionPoints(20))).toEqual(new Set([5]));
    expect(new Set(questionPoints(25))).toEqual(new Set([4]));
  });

  it("서술형 개수를 문항 수에 맞춰 제안한다", () => {
    expect(QUESTION_COUNTS.map(suggestWritten)).toEqual([3, 4, 5, 6]);
  });
});
