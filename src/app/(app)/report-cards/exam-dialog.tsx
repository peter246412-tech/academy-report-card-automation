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
import { NativeSelect } from "@/components/ui/native-select";
import { EXAM_KIND_LABELS, type ExamKind } from "@/lib/config/report";
import { examDefaults, type ExamRow } from "@/lib/report-cards";
import { termLabel, type Term } from "@/lib/terms";
import { saveExam } from "./actions";

/** 시험을 만들거나 정보를 고친다. kinds는 이 분기에서 고를 수 있는 시험이다. */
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
          {exam ? "시험 정보 고치기" : "시험 만들기"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{exam ? "시험 정보 고치기" : "시험 만들기"}</DialogTitle>
          <DialogDescription>
            {termLabel(term)} 시험입니다. 제목은 성적표 첫 쪽에 인쇄됩니다.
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
      <div className="grid grid-cols-2 gap-4">
        <Field label="시험">
          {(id) => (
            <NativeSelect
              id={id}
              className="w-full"
              value={value.kind}
              onChange={(event) => {
                const kind = event.target.value as ExamKind;
                setValue({ ...value, kind, ...examDefaults(term, kind) });
              }}
            >
              {kinds.map((kind) => (
                <option key={kind} value={kind}>
                  {EXAM_KIND_LABELS[kind]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="성적표에 적을 달">
          {(id) => (
            <Input
              id={id}
              type="month"
              placeholder="2026-12"
              value={value.outputMonth}
              onChange={(event) => setValue({ ...value, outputMonth: event.target.value })}
              required
            />
          )}
        </Field>
      </div>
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
          {pending ? "저장 중" : exam ? "저장하기" : "시험 만들기"}
        </Button>
      </div>
    </form>
  );
}
