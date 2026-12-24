"use client";

import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { Field, SaveMessage, useSave } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { EXAM_KIND_LABELS, EXAM_KINDS, type ExamKind } from "@/lib/config/report";
import { examDefaults, type ExamRow } from "@/lib/report-cards";
import { termLabel, type Term } from "@/lib/terms";
import { saveExam } from "./actions";

/** 성적표를 생성하거나 제목과 달을 고친다. kinds는 이 분기에서 고를 수 있는 중간·기말이다. */
export function ExamDialog({
  term,
  exam,
  kinds,
}: {
  term: Term;
  exam?: ExamRow;
  kinds: ExamKind[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={exam ? "outline" : "default"} size="lg">
          {exam ? "제목 · 달 고치기" : "성적표 생성"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{exam ? "성적표 제목 · 달 고치기" : "성적표 생성"}</DialogTitle>
          <DialogDescription>
            {exam
              ? `${termLabel(term)} 성적표입니다. 제목은 성적표 첫 쪽에 인쇄됩니다.`
              : `${termLabel(term)} 성적표를 만듭니다. 지금 재원생이 반별로 저절로 들어가고, 나중에 추가한 학생도 들어갑니다.`}
          </DialogDescription>
        </DialogHeader>
        <ExamForm term={term} exam={exam} kinds={kinds} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ExamForm({
  term,
  exam,
  kinds,
  onDone,
}: {
  term: Term;
  exam?: ExamRow;
  kinds: ExamKind[];
  onDone: () => void;
}) {
  const router = useRouter();
  const { pending, error, save } = useSave();
  const [value, setValue] = useState(() =>
    exam
      ? {
          kind: exam.kind,
          reportTitle: exam.report_title,
          commentSectionTitle: exam.comment_section_title,
          outputMonth: exam.output_month.slice(0, 7),
        }
      : {
          kind: kinds[0],
          commentSectionTitle: "Report cards for",
          ...examDefaults(term, kinds[0]),
        },
  );

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    save(
      () =>
        saveExam({
          ...value,
          id: exam?.id ?? null,
          termId: term.id,
          updatedAt: exam?.updated_at ?? null,
        }),
      (id) => {
        onDone();
        if (!exam) router.push(`/report-cards?term=${term.id}&exam=${id}`);
      },
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">어떤 성적표인가요?</legend>
        <div className="grid grid-cols-2 gap-2">
          {EXAM_KINDS.map((kind) => (
            <label
              key={kind}
              className="flex h-12 cursor-pointer items-center gap-2.5 rounded-lg border border-input bg-card px-4 text-base has-checked:border-gold has-checked:bg-notice has-checked:font-semibold has-disabled:cursor-default has-disabled:bg-muted has-disabled:text-muted-foreground"
            >
              <input
                type="radio"
                name="kind"
                value={kind}
                checked={value.kind === kind}
                disabled={!kinds.includes(kind)}
                onChange={() => setValue({ ...value, kind, ...examDefaults(term, kind) })}
                className="size-5 shrink-0 accent-primary"
              />
              {EXAM_KIND_LABELS[kind]}
              {!kinds.includes(kind) && <span className="text-sm">이미 있음</span>}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="성적표에 적을 달">
        {(id) => (
          <Input
            id={id}
            type="month"
            placeholder="2026-12"
            className="w-44"
            value={value.outputMonth}
            onChange={(event) => setValue({ ...value, outputMonth: event.target.value })}
            required
          />
        )}
      </Field>
      <Field label="성적표 제목">
        {(id) => (
          <Input
            id={id}
            value={value.reportTitle}
            maxLength={100}
            onChange={(event) => setValue({ ...value, reportTitle: event.target.value })}
            required
          />
        )}
      </Field>
      <Field label="코멘트 쪽 제목">
        {(id) => (
          <Input
            id={id}
            value={value.commentSectionTitle}
            maxLength={100}
            onChange={(event) => setValue({ ...value, commentSectionTitle: event.target.value })}
          />
        )}
      </Field>
      <SaveMessage error={error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? "저장 중" : exam ? "저장하기" : "성적표 생성하기"}
        </Button>
      </div>
    </form>
  );
}
