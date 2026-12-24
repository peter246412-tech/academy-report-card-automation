import type { AwardScore, AwardUnranked } from "@/lib/report-cards";

export const REASON_LABELS: Record<AwardUnranked["reason"], string> = {
  withdrawn: "퇴원",
  missing: "미입력 있음",
  absent: "결시 있음",
  na: "Grammar 해당 없음",
};

export const scoreText = (score: AwardScore | undefined) =>
  score === "na" ? "해당 없음" : (score ?? "–");
