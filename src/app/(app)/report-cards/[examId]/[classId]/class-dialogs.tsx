"use client";

import { useState } from "react";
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
import { addReportCard } from "../../actions";

export type AddableStudent = { id: string; name: string; detail: string };

/** 재원생은 저절로 들어가므로 휴원생처럼 명단에 없는 학생을 넣을 때만 쓴다. */
export function AddStudentDialog({
  examId,
  classId,
  className,
  addable,
}: {
  examId: string;
  classId: string;
  className: string;
  /** 이 성적표의 어느 반에도 없는 학생. */
  addable: AddableStudent[];
}) {
  const [query, setQuery] = useState("");
  const { pending, error, notice, save } = useSave();
  const search = query.trim();
  const found = addable.filter((student) => student.name.includes(search));

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          학생 직접 넣기
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{className}에 학생 직접 넣기</DialogTitle>
          <DialogDescription>
            재원생은 저절로 들어갑니다. 시험을 본 뒤 휴원한 학생처럼 표에 없는 학생만 여기서 넣어
            주세요.
          </DialogDescription>
        </DialogHeader>
        <SaveMessage error={error} notice={notice} />
        <Input
          aria-label="넣을 학생 이름 검색"
          placeholder="넣을 학생 이름 검색"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <ul>
          {found.slice(0, 20).map((student) => (
            <li
              key={student.id}
              className="flex items-center justify-between gap-3 border-b border-border-soft py-1.5 last:border-0"
            >
              <span>
                {student.name}
                <span className="ml-2">{student.detail}</span>
              </span>
              <Button
                variant="outline"
                aria-label={`${student.name} 넣기`}
                disabled={pending}
                onClick={() =>
                  save(
                    () => addReportCard(examId, classId, student.id),
                    () => `${student.name} 학생을 넣었습니다.`,
                  )
                }
              >
                넣기
              </Button>
            </li>
          ))}
          {found.length === 0 && (
            <li className="py-3">
              {addable.length === 0
                ? "모든 학생이 이미 성적표에 들어 있습니다."
                : "찾는 학생이 없습니다. 이미 성적표에 들어 있는 학생은 여기에 나오지 않습니다."}
            </li>
          )}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
