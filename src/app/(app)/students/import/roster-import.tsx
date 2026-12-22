"use client";

import { useMemo, useState } from "react";
import { DataTable, Td, Th } from "@/components/app/data-table";
import { Field, SaveMessage, useSave } from "@/components/app/form";
import { TermLink } from "@/components/app/term-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ClassRow } from "@/lib/classes";
import type { StudentRow } from "@/lib/data/school";
import { checkRoster, parseRoster } from "@/lib/roster";
import { registerRoster } from "../actions";

export function RosterImport({
  students,
  classes,
  today,
}: {
  students: StudentRow[];
  classes: ClassRow[];
  today: string;
}) {
  const [text, setText] = useState("");
  const [enrolledAt, setEnrolledAt] = useState(today);
  // 기본 선택과 다르게 바꾼 줄만 기억한다.
  const [changed, setChanged] = useState<Record<number, boolean>>({});
  const { pending, error, notice, save } = useSave();

  const entries = useMemo(
    () => checkRoster(parseRoster(text), classes, students),
    [text, classes, students],
  );
  const isSelected = (entry: (typeof entries)[number]) =>
    !entry.error && (changed[entry.line] ?? entry.selected);
  const selected = entries.filter(isSelected);
  const missingClasses = [
    ...new Set(entries.filter((e) => e.className && !e.classId).map((e) => e.className)),
  ];

  function register() {
    save(
      () =>
        registerRoster({
          enrolledAt,
          rows: selected.map((entry) => ({ name: entry.name, classId: entry.classId! })),
        }),
      (count) => {
        setText("");
        setChanged({});
        return `${count}명을 등록했습니다.`;
      },
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Field label="엑셀에서 요일, 시간, 반 이름, 학생 이름 4열을 복사해 붙여넣으세요">
        {(id) => (
          <textarea
            id={id}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setChanged({});
            }}
            rows={entries.length > 0 ? 4 : 10}
            spellCheck={false}
            className="w-full max-w-3xl rounded-lg border border-input bg-card px-3.5 py-2 text-base outline-none focus-visible:border-gold focus-visible:ring-3 focus-visible:ring-gold/30 md:text-sm"
          />
        )}
      </Field>

      {missingClasses.length > 0 && (
        <p className="text-sm text-notice-foreground">
          없는 반: {missingClasses.join(", ")}.{" "}
          <TermLink href="/classes/new">반 추가</TermLink>에서 먼저 만든 뒤 다시
          붙여넣어 주세요.
        </p>
      )}

      {entries.length > 0 && (
        <>
          <DataTable>
            <thead>
              <tr>
                <Th>등록</Th>
                <Th>이름</Th>
                <Th>반</Th>
                <Th>요일</Th>
                <Th>시간</Th>
                <Th>확인할 내용</Th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.line}>
                  <Td>
                    <label className="-mx-2 flex h-full min-h-11 min-w-11 items-center px-2">
                      <input
                        type="checkbox"
                        aria-label={`${entry.name || `${entry.line}번째 줄`} 등록`}
                        checked={isSelected(entry)}
                        disabled={Boolean(entry.error)}
                        onChange={(event) =>
                          setChanged({ ...changed, [entry.line]: event.target.checked })
                        }
                        className="size-4 accent-primary"
                      />
                    </label>
                  </Td>
                  <Td>{entry.name}</Td>
                  <Td>{entry.className}</Td>
                  <Td>{entry.days}</Td>
                  <Td className="tabular-nums">{entry.timeSlot}</Td>
                  <Td>
                    {entry.error && <span className="font-medium text-notice-foreground">{entry.error}</span>}
                    {entry.error && entry.warnings.length > 0 && " · "}
                    <span className="text-notice-foreground">{entry.warnings.join(" · ")}</span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <p className="text-sm text-muted-foreground">
            같은 이름이 있는 줄은 자동으로 고르지 않습니다. 다른 학생이 맞을 때만 체크하세요. 이미
            등록된 학생은 바뀌지 않습니다.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="등록일">
              {(id) => (
                <Input
                  id={id}
                  type="date"
                  value={enrolledAt}
                  onChange={(event) => setEnrolledAt(event.target.value)}
                  className="w-40"
                />
              )}
            </Field>
            <Button onClick={register} disabled={pending || selected.length === 0}>
              {pending ? "등록하는 중" : `${selected.length}명 등록`}
            </Button>
          </div>
        </>
      )}
      <SaveMessage error={error} notice={notice} />
    </div>
  );
}
