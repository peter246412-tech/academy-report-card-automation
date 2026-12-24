"use client";

import { useState, type SubmitEvent } from "react";
import { SaveMessage, useSave } from "@/components/app/form";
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
import type { Subject } from "@/lib/config/report";
import type { ReportCardRow } from "@/lib/report-cards";
import { addReportCard, removeReportCard, saveExamSubjects } from "../../actions";
import { SubjectCheckboxes } from "../../subject-checkboxes";

export function SubjectsDialog({
  examId,
  classId,
  subjects,
}: {
  examId: string;
  classId: string;
  subjects: Subject[];
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(subjects);
  const { pending, error, save } = useSave();

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    save(
      () => saveExamSubjects(examId, classId, value, subjects),
      () => setOpen(false),
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          평가 과목
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>평가 과목</DialogTitle>
          <DialogDescription>
            뺀 과목은 평균과 시상에서 빠집니다. 입력한 점수는 지워지지 않아 다시 넣으면 그대로
            나옵니다.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <SubjectCheckboxes value={value} onChange={setValue} />
          <SaveMessage error={error} />
          <div className="flex justify-end">
            <Button type="submit" disabled={pending || value.length === 0}>
              {pending ? "저장하는 중" : "저장"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export type AddableStudent = { id: string; name: string; className: string | null; inClass: boolean };

export function StudentsDialog({
  examId,
  classId,
  cards,
  addable,
}: {
  examId: string;
  classId: string;
  cards: ReportCardRow[];
  /** 이 시험에 아직 없는 학생. 지금 이 반 학생이 앞에 온다. */
  addable: AddableStudent[];
}) {
  const [query, setQuery] = useState("");
  const { pending, error, save } = useSave();
  const search = query.trim();
  const found = addable.filter((student) =>
    search ? student.name.includes(search) : student.inClass,
  );

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          응시 학생
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>응시 학생</DialogTitle>
          <DialogDescription>
            뺀 학생은 평균과 시상에서 빠집니다. 입력한 내용은 남아 있어 다시 넣으면 그대로 나옵니다.
          </DialogDescription>
        </DialogHeader>
        <SaveMessage error={error} />
        <section aria-label="넣을 학생">
          <Input
            aria-label="넣을 학생 이름 검색"
            placeholder="넣을 학생 이름 검색"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <ul className="mt-2">
            {found.slice(0, 20).map((student) => (
              <Person key={student.id} name={student.name} detail={student.className ?? "미배정"}>
                <Button
                  variant="outline"
                  aria-label={`${student.name} 넣기`}
                  disabled={pending}
                  onClick={() => save(() => addReportCard(examId, classId, student.id))}
                >
                  넣기
                </Button>
              </Person>
            ))}
            {found.length === 0 && (
              <li className="py-3 text-muted-foreground">
                {search ? "찾는 학생이 없습니다." : "이 반 재원생은 모두 들어 있습니다."}
              </li>
            )}
          </ul>
        </section>
        <section aria-label="들어 있는 학생" className="border-t pt-3">
          <h3 className="font-medium">들어 있는 학생 {cards.length}명</h3>
          <ul>
            {cards.map((card) => (
              <Person key={card.id} name={card.student_name}>
                <Button
                  variant="ghost"
                  aria-label={`${card.student_name} 빼기`}
                  disabled={pending}
                  onClick={() => save(() => removeReportCard(card.id))}
                >
                  빼기
                </Button>
              </Person>
            ))}
          </ul>
        </section>
      </DialogContent>
    </Dialog>
  );
}

function Person({
  name,
  detail,
  children,
}: {
  name: string;
  detail?: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center justify-between gap-3 border-b border-border-soft py-1.5 last:border-0">
      <span>
        {name}
        {detail && <span className="ml-2 text-muted-foreground">{detail}</span>}
      </span>
      {children}
    </li>
  );
}
