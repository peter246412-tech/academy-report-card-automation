"use client";

import { useState } from "react";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Section } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AWARD_LABELS,
  SUBJECT_LABELS,
  type AwardCriteria,
  type Subject,
} from "@/lib/config/report";
import type { AwardResultRow } from "@/lib/data/reports";
import { formatDateTime } from "@/lib/dates";
import type { AwardPreview, AwardRank, AwardScore, AwardUnranked } from "@/lib/report-cards";
import { cn } from "@/lib/utils";
import { cancelAward, confirmAward } from "../../../actions";

/** 점수가 같은지만 본다. 확정 뒤 이름을 고친 것은 바뀐 것으로 치지 않는다. */
const signature = (ranking: AwardRank[]) =>
  JSON.stringify(
    ranking.map((item) => [item.student_id, item.rank, Object.entries(item.scores).sort()]).sort(),
  );

const REASON_LABELS: Record<AwardUnranked["reason"], string> = {
  withdrawn: "퇴원",
  missing: "미입력 있음",
  absent: "결시 있음",
  na: "Grammar 해당 없음",
};

/** 같은 열의 소수 자릿수를 맞춰 자리가 어긋나지 않게 한다. */
function columnText(values: (AwardScore | undefined)[]) {
  const digits = Math.max(
    0,
    ...values.map((value) => (typeof value === "number" ? decimals(value) : 0)),
  );
  return (value: AwardScore | undefined) =>
    value === "na"
      ? "해당 없음"
      : typeof value === "number"
        ? value.toFixed(digits)
        : (value ?? "–");
}
const decimals = (value: number) => String(value).split(".")[1]?.length ?? 0;

/** 1위는 금색으로 채우고 2위와 3위는 테두리로 구분한다. */
const RANK_STYLES: Record<number, string> = {
  1: "border-gold bg-gold",
  2: "border-gold bg-card",
  3: "border-notice-border bg-card",
};

export function AwardBoard({
  examId,
  classId,
  criteria,
  available,
  subjects,
  preview,
  awards,
  readOnly,
}: {
  examId: string;
  classId: string;
  criteria: AwardCriteria;
  available: AwardCriteria[];
  subjects: Subject[];
  preview: AwardPreview;
  awards: AwardResultRow[];
  readOnly: boolean;
}) {
  const confirmed = awards.find((award) => award.criteria === criteria);
  const [topN, setTopN] = useState(String(confirmed?.top_n ?? 3));
  const count = /^\d+$/.test(topN) ? Math.min(Number(topN), 50) : 0;
  const winners = preview.ranking.filter((item) => item.rank <= count);
  const winnerNames = winners.map((item) => `${item.rank}위 ${item.name}`).join(", ");
  const outdated = confirmed && signature(confirmed.result) !== signature(preview.ranking);
  const blocked = preview.missing.length > 0 || preview.ranking.length === 0 || count < 1;

  const everyone = [...preview.ranking, ...preview.unranked];
  const scoreTexts = Object.fromEntries(
    subjects.map((subject) => [subject, columnText(everyone.map((item) => item.scores[subject]))]),
  );
  const totalText = columnText(preview.ranking.map((item) => item.total));
  /** 순위를 정한 기준 열을 굵게 보여준다. */
  const numberCell = (column: AwardCriteria) =>
    cn("text-right tabular-nums", column === criteria && "text-base font-bold");

  return (
    <div className="flex flex-col gap-9">
      <Section
        title="순위표"
        aside={count > 0 ? `시상 대상 ${winners.length}명` : undefined}
        action={
          !readOnly && (
            <ConfirmDialog
              trigger={
                <Button size="lg" disabled={blocked}>
                  {confirmed ? "시상 다시 확정하기" : "시상 확정하기"}
                </Button>
              }
              title={`${AWARD_LABELS[criteria]} 시상을 확정할까요?`}
              confirmLabel="확정하기"
              onConfirm={() =>
                confirmAward({ examId, classId, criteria, topN: count, ranking: preview.ranking })
              }
            >
              시상 대상은 {winners.length}명입니다: {winnerNames}.{" "}
              {confirmed
                ? "전에 확정한 명단은 이 명단으로 바뀝니다."
                : "확정한 명단은 점수가 바뀌어도 그대로 남으며, 다시 확정하거나 취소할 수 있습니다."}
            </ConfirmDialog>
          )
        }
      >
        <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          <nav aria-label="시상 기준" className="flex flex-wrap gap-2">
            {available.map((value) => (
              <TermLink
                key={value}
                plain
                replace
                scroll={false}
                href={`/report-cards/${examId}/${classId}/awards?criteria=${value}`}
                aria-current={value === criteria ? "page" : undefined}
                className={cn(
                  "flex h-11 items-center rounded-full border px-4 text-sm transition-colors md:h-10",
                  value === criteria
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card text-secondary-foreground hover:border-gold",
                )}
              >
                {AWARD_LABELS[value]}
              </TermLink>
            ))}
          </nav>
          <label className="flex items-center gap-2 text-sm">
            상위
            <Input
              type="number"
              min={1}
              max={50}
              value={topN}
              onChange={(event) => setTopN(event.target.value)}
              className="w-20 text-center tabular-nums"
              aria-label="시상 순위"
            />
            위까지
          </label>
        </div>

        {preview.missing.length > 0 && (
          <p
            role="status"
            className="mb-4 rounded-lg bg-notice px-3 py-2 text-sm text-notice-foreground"
          >
            미입력 학생이 있어 확정할 수 없습니다: {preview.missing.join(", ")}. 시험을 보지 않은
            과목은 X로 적어 주세요.
          </p>
        )}
        <DataTable>
          <thead>
            <tr>
              <Th className="w-20 text-center">순위</Th>
              <Th className="min-w-28">이름</Th>
              {subjects.map((subject) => (
                <Th key={subject} className="w-32 text-right">
                  {SUBJECT_LABELS[subject]}
                </Th>
              ))}
              <Th className="w-24 text-right">총점</Th>
              <Th className="w-24 text-right">평균</Th>
              <Th className="w-44 pl-8">시상</Th>
            </tr>
          </thead>
          <tbody>
            {preview.ranking.map((item) => {
              const wins = item.rank <= count;
              return (
                <tr key={item.student_id} className={cn(wins && "bg-notice")}>
                  <Td className="text-center">
                    <span
                      className={cn(
                        "inline-flex h-8 min-w-12 items-center justify-center rounded-full border px-2 tabular-nums",
                        wins ? "font-bold" : "font-medium",
                        (wins && RANK_STYLES[item.rank]) || "border-transparent",
                      )}
                    >
                      {item.rank}위
                    </span>
                  </Td>
                  <Td className={cn("text-base", wins ? "font-bold" : "font-medium")}>
                    {item.name}
                  </Td>
                  {subjects.map((subject) => (
                    <Td key={subject} className={numberCell(subject)}>
                      {scoreTexts[subject](item.scores[subject])}
                    </Td>
                  ))}
                  <Td className={numberCell("total")}>{totalText(item.total)}</Td>
                  <Td className={numberCell("average")}>{item.average.toFixed(1)}</Td>
                  <Td className="pl-8 font-semibold text-notice-foreground">{wins && "시상"}</Td>
                </tr>
              );
            })}
            {preview.ranking.length + preview.unranked.length === 0 && (
              <EmptyRow colSpan={subjects.length + 5}>
                아직 학생이 없습니다. 성적 입력 화면의 [응시 학생]에서 학생을 넣어 주세요.
              </EmptyRow>
            )}
          </tbody>
          {preview.unranked.length > 0 && (
            <tbody className="text-muted-foreground">
              <tr>
                <th
                  scope="rowgroup"
                  colSpan={subjects.length + 5}
                  className="h-13 border-t px-2 pt-4 text-left text-sm font-medium"
                >
                  순위에서 뺀 학생 {preview.unranked.length}명
                </th>
              </tr>
              {preview.unranked.map((item) => (
                <tr key={item.student_id} className="bg-muted">
                  <Td className="text-center">–</Td>
                  <Td>{item.name}</Td>
                  {subjects.map((subject) => (
                    <Td key={subject} className="text-right tabular-nums">
                      {scoreTexts[subject](item.scores[subject])}
                    </Td>
                  ))}
                  <Td className="text-right">–</Td>
                  <Td className="text-right">–</Td>
                  <Td className="pl-8">{REASON_LABELS[item.reason]}</Td>
                </tr>
              ))}
            </tbody>
          )}
        </DataTable>
        <p className="mt-4 text-sm">
          결시한 과목이 있거나 퇴원한 학생은 순위에서 뺍니다.{" "}
          {criteria === "total" && subjects.includes("grammar")
            ? "Grammar가 ‘해당 없음’인 학생은 총점 시상에서만 빠집니다. "
            : criteria === "average" && subjects.includes("grammar")
              ? "Grammar가 ‘해당 없음’인 학생은 나머지 과목으로 평균을 냅니다. "
              : ""}
          같은 점수는 같은 순위이며 모두 시상합니다.
        </p>
      </Section>

      {awards.length > 0 && (
        <Section title="확정한 시상" aside={`${awards.length}건`}>
          <ul className="flex flex-col gap-3">
            {available
              .flatMap((value) => awards.filter((award) => award.criteria === value))
              .concat(awards.filter((award) => !available.includes(award.criteria)))
              .map((award) => (
                <li
                  key={award.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-5 py-4"
                >
                  <div>
                    <p className="font-medium">
                      {AWARD_LABELS[award.criteria]} 상위 {award.top_n}위
                    </p>
                    <p className="mt-1 text-sm">
                      {award.result
                        .filter((item) => item.rank <= award.top_n)
                        .map((item) => `${item.rank}위 ${item.name}`)
                        .join(" · ")}
                    </p>
                    <p className="mt-1 text-sm text-secondary-foreground tabular-nums">
                      {award.confirmed_by_name} {formatDateTime(award.confirmed_at)} 확정
                    </p>
                    {award === confirmed && outdated && !readOnly && (
                      <p className="mt-2 w-fit rounded-sm bg-notice px-1.5 py-0.5 text-sm text-notice-foreground">
                        확정한 뒤 점수나 대상 학생이 바뀌었습니다. 위 순위표를 보고 다시 확정해
                        주세요.
                      </p>
                    )}
                  </div>
                  {!readOnly && (
                    <ConfirmDialog
                      trigger={
                        <Button
                          variant="outline"
                          aria-label={`${AWARD_LABELS[award.criteria]} 확정 취소하기`}
                        >
                          확정 취소하기
                        </Button>
                      }
                      title={`${AWARD_LABELS[award.criteria]} 시상 확정을 취소할까요?`}
                      confirmLabel="확정 취소하기"
                      onConfirm={() => cancelAward(award.id)}
                    >
                      확정한 명단이 지워집니다. 점수는 그대로 남아 있어 언제든 다시 확정할 수
                      있습니다.
                    </ConfirmDialog>
                  )}
                </li>
              ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
