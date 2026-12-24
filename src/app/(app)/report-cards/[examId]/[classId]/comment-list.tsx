"use client";

import { useRef, useState } from "react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { SaveMessage } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { SUBJECT_LABELS, type Subject } from "@/lib/config/report";
import { isNotApplicable, type ReportCardRow } from "@/lib/report-cards";
import { cn } from "@/lib/utils";
import { polishCard, restoreComment } from "../../actions";
import type { Cells } from "./use-cells";

/** 학생별 과목 코멘트. */
export function CommentList({
  cards,
  subjects,
  cells,
  readOnly,
  aiReady,
  showClass,
}: {
  cards: ReportCardRow[];
  subjects: Subject[];
  cells: Cells;
  readOnly: boolean;
  aiReady: boolean;
  /** 문법반 화면에서는 정규반 이름을 함께 보여준다. */
  showClass: boolean;
}) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ error: string | null; notice: string | null }>({
    error: null,
    notice: null,
  });
  const stopped = useRef(false);

  const written = (card: ReportCardRow) => subjects.filter((subject) => card.comments[subject]);
  // 전체 다듬기는 이미 다듬은 코멘트를 다시 보내지 않는다.
  const unpolished = cards
    .map((card) => ({
      card,
      subjects: written(card).filter((subject) => !card.originals[subject]),
    }))
    .filter(({ subjects }) => subjects.length > 0);

  // 한 학생씩 보낸다. 중간에 실패해도 앞에서 끝난 학생의 결과는 저장되어 있다.
  async function polish(targets: { card: ReportCardRow; subjects: Subject[] }[]) {
    stopped.current = false;
    setResult({ error: null, notice: null });
    const requested = targets.reduce((sum, { subjects }) => sum + subjects.length, 0);
    let saved = 0;
    let handled = 0;
    let error: string | null = null;
    for (const [done, { card, subjects }] of targets.entries()) {
      if (stopped.current) break;
      setProgress({ done, total: targets.length });
      const outcome = await polishCard(card.id, subjects).catch(() => ({
        ok: false as const,
        message: "서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      }));
      if (!outcome.ok) {
        error = `${card.student_name}: ${outcome.message}`;
        break;
      }
      saved += outcome.data;
      handled += subjects.length;
    }
    setProgress(null);
    const skipped = handled - saved;
    setResult({
      error,
      notice:
        saved > 0 || !error
          ? [
              `코멘트 ${saved}개를 다듬었습니다.`,
              skipped > 0 && `처리하는 사이 고친 ${skipped}개는 그대로 두었습니다.`,
              handled < requested && `${requested - handled}개는 아직 다듬지 않았습니다.`,
            ]
              .filter(Boolean)
              .join(" ")
          : null,
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            disabled={!aiReady || cells.busy || progress !== null || unpolished.length === 0}
            onClick={() => polish(unpolished)}
          >
            코멘트 전체 AI로 다듬기
          </Button>
          {progress ? (
            <>
              <p role="status" className="text-sm tabular-nums">
                {progress.total}명 중 {progress.done + 1}번째 학생을 다듬는 중
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  stopped.current = true;
                }}
              >
                멈추기
              </Button>
            </>
          ) : (
            <p className="text-sm">
              {aiReady
                ? "학생 이름은 가리고 보내며, 원문은 따로 남습니다."
                : "AI 다듬기가 아직 연결되지 않았습니다. 원장님께 연결을 요청해 주세요."}
            </p>
          )}
        </div>
      )}
      <SaveMessage {...result} />
      <ul className="flex flex-col gap-4">
        {cards.map((card) => (
          <li key={card.id} className="rounded-xl border bg-card p-5 md:p-6">
            <div className="mb-4 flex min-h-10 items-center justify-between gap-3">
              <h3 className="text-[0.9375rem] font-semibold">
                {card.student_name}
                {showClass && (
                  <span className="ml-2 text-sm font-normal">{card.class_name_snapshot}</span>
                )}
              </h3>
              {!readOnly && aiReady && (
                <Button
                  variant="outline"
                  aria-label={`${card.student_name} AI 다듬기`}
                  disabled={cells.busy || progress !== null || written(card).length === 0}
                  onClick={() => polish([{ card, subjects: written(card) }])}
                >
                  AI로 다듬기
                </Button>
              )}
            </div>
            <div className="grid gap-x-6 gap-y-4 lg:grid-cols-2">
              {subjects
                .filter((subject) => !isNotApplicable(card, subject) || card.comments[subject])
                .map((subject) => (
                  <CommentField
                    key={subject}
                    card={card}
                    subject={subject}
                    cells={cells}
                    readOnly={readOnly}
                    busy={cells.busy || progress !== null}
                  />
                ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CommentField({
  card,
  subject,
  cells,
  readOnly,
  busy,
}: {
  card: ReportCardRow;
  subject: Subject;
  cells: Cells;
  readOnly: boolean;
  busy: boolean;
}) {
  const field = `comment.${subject}` as const;
  const original = card.originals[subject];
  const saved = card.comments[subject] ?? "";
  const score = card.scores[subject];
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">
          {SUBJECT_LABELS[subject]}
          <span className="ml-2 font-normal tabular-nums">
            {isNotApplicable(card, subject)
              ? "해당 없음"
              : score === "X"
                ? "결시"
                : score
                  ? `${score}점`
                  : "점수 미입력"}
          </span>
        </span>
        <textarea
          aria-label={`${card.student_name} ${SUBJECT_LABELS[subject]} 코멘트`}
          value={cells.text(card, field)}
          readOnly={readOnly}
          maxLength={5000}
          rows={4}
          onChange={(event) => cells.setCells([{ card, field, text: event.target.value }])}
          className={cn(
            "field-sizing-content min-h-24 w-full rounded-lg border border-input bg-card px-3 py-2 text-base leading-relaxed outline-none read-only:bg-muted focus-visible:border-gold focus-visible:ring-3 focus-visible:ring-gold/30 md:text-sm",
            cells.issue(card, field) && "border-notice-foreground bg-notice",
          )}
        />
      </label>
      {original && (
        <details className="text-sm">
          <summary className="flex min-h-10 w-fit cursor-pointer items-center underline underline-offset-4 [&::-webkit-details-marker]:hidden">
            AI로 다듬기 전 원문 보기
          </summary>
          <p className="mt-2 whitespace-pre-wrap">{original}</p>
          {!readOnly && (
            <ConfirmDialog
              trigger={
                <Button variant="outline" className="mt-2" disabled={busy}>
                  원문으로 되돌리기
                </Button>
              }
              title="다듬기 전 원문으로 되돌릴까요?"
              confirmLabel="되돌리기"
              onConfirm={() => restoreComment(card.id, subject, saved)}
            >
              지금 코멘트가 지워지고 다듬기 전 원문으로 바뀝니다.
            </ConfirmDialog>
          )}
        </details>
      )}
    </div>
  );
}
