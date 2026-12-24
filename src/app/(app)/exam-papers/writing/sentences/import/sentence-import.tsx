"use client";

import { useMemo, useState } from "react";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { Field, SaveMessage, useSave } from "@/components/app/form";
import { Section } from "@/components/app/page-layout";
import { Steps } from "@/components/app/steps";
import { TermLink } from "@/components/app/term-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { readDocx } from "@/lib/writing/docx";
import {
  findDuplicates,
  leaksAnswer,
  parseSentences,
  questionKey,
  sentenceIssues,
  type ParsedBank,
  type ParsedSentence,
} from "@/lib/writing/sentences";
import { sortUnits } from "@/lib/writing/units";
import { importSentences } from "../../actions";

type Row = ParsedSentence & { excluded: boolean; flagged: boolean };

/** Word 파일을 이 컴퓨터에서 읽어 미리 보여주고, 고친 뒤 저장한다. */
export function SentenceImport({
  existing,
  existingUnits,
}: {
  existing: { unit: string; korean: string }[];
  existingUnits: string[];
}) {
  const [parsed, setParsed] = useState<Pick<ParsedBank, "skipped" | "notes"> | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [view, setView] = useState("flagged");
  const [fileError, setFileError] = useState<string | null>(null);
  const { pending, error, notice, save } = useSave();

  const duplicates = useMemo(() => findDuplicates([...existing, ...rows]), [existing, rows]);
  const issuesOf = (row: Row) => {
    const same = duplicates.get(questionKey(row.korean));
    return [
      ...(row.note ? [row.note] : []),
      ...sentenceIssues(row),
      ...(same ? [`같은 문제가 또 있습니다 (${sortUnits(same).join(", ")})`] : []),
    ];
  };
  const units = sortUnits(rows.map((row) => row.unit));
  const flagged = rows.filter((row) => row.flagged);
  const excluded = rows.filter((row) => row.excluded);
  const empty = rows.filter((row) => !row.korean.trim() || !row.english.trim());
  const shown =
    view === "flagged"
      ? flagged
      : view === "excluded"
        ? excluded
        : rows.filter((row) => row.unit === view);

  async function open(file: File) {
    setFileError(null);
    try {
      const { sentences, skipped, notes } = parseSentences(
        await readDocx(await file.arrayBuffer()),
      );
      if (sentences.length === 0) {
        setFileError(
          "문장을 찾지 못했습니다. ‘Alpha 1-1’ 같은 단원 제목이 있는 파일인지 확인해 주세요.",
        );
        return;
      }
      const fresh = sentences.filter((item) => !existingUnits.includes(item.unit));
      const kept = sortUnits(sentences.map((item) => item.unit)).filter((unit) =>
        existingUnits.includes(unit),
      );
      const all = findDuplicates([...existing, ...fresh]);
      setRows(
        fresh.map((item) => ({
          ...item,
          excluded: leaksAnswer(item.korean, item.english),
          // 고치는 동안 줄이 사라지지 않게 처음 판단을 기억한다.
          flagged:
            item.note !== null ||
            sentenceIssues(item).length > 0 ||
            all.has(questionKey(item.korean)),
        })),
      );
      setParsed({
        skipped,
        notes: [
          ...(kept.length > 0
            ? [`이미 문장 은행에 있는 단원은 건드리지 않습니다: ${kept.join(", ")}`]
            : []),
          ...notes,
        ],
      });
      setView("flagged");
    } catch {
      setFileError("Word 파일(.docx)로 읽을 수 없습니다. 파일을 다시 골라 주세요.");
    }
  }

  const change = (line: number, next: Partial<Row>) =>
    setRows(rows.map((row) => (row.line === line ? { ...row, ...next } : row)));

  function submit() {
    save(
      () =>
        importSentences(
          units.flatMap((unit) =>
            rows
              .filter((row) => row.unit === unit)
              .map(({ korean, english, excluded }, index) => ({
                unit,
                sort_no: index + 1,
                korean,
                english,
                excluded,
              })),
          ),
        ),
      (count) => {
        setParsed(null);
        setRows([]);
        return `${count}문장을 문장 은행에 넣었습니다.`;
      },
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Steps
        steps={["파일 고르기", "확인하고 고치기", "저장 완료"]}
        current={parsed ? 2 : notice ? 3 : 1}
      />
      <SaveMessage error={error ?? fileError} notice={notice} />
      {notice && (
        <TermLink href="/exam-papers/writing/sentences" className="w-fit">
          문장 은행에서 보기
        </TermLink>
      )}
      <Field label="Alpha 문장 파일" hint="파일은 이 컴퓨터에서만 읽고, 확인한 문장만 저장합니다.">
        {(id) => (
          <input
            id={id}
            type="file"
            accept=".docx"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void open(file);
            }}
            className="h-11 w-full max-w-md rounded-lg border border-input bg-card p-1.5 text-sm file:mr-3 file:h-full file:rounded-md file:border file:border-input file:bg-background file:px-3 file:font-medium"
          />
        )}
      </Field>

      {parsed && (
        <>
          {parsed.notes.length + parsed.skipped.length > 0 && (
            <div className="rounded-xl border border-notice-border bg-notice px-5 py-4">
              {parsed.notes.map((note) => (
                <p key={note}>{note}</p>
              ))}
              {parsed.skipped.length > 0 && (
                <p>
                  문장이 아니라서 넣지 않은 줄:{" "}
                  {parsed.skipped
                    .map((item) => `${item.unit ? `${item.unit} 단원 ` : ""}“${item.text}”`)
                    .join(", ")}
                </p>
              )}
            </div>
          )}
          {rows.length > 0 && (
            <Section
              title="문장 확인"
              aside={`${units.length}개 단원 ${rows.length}문장`}
              action={
                <div className="flex flex-wrap items-center gap-3">
                  {empty.length > 0 && (
                    <p
                      role="status"
                      className="rounded-md bg-notice px-2.5 py-1.5 text-sm font-medium text-notice-foreground"
                    >
                      빈칸이 있는 문장 {empty.length}개를 채우거나 빼 주세요
                    </p>
                  )}
                  <Button size="lg" disabled={pending || empty.length > 0} onClick={submit}>
                    {pending ? "저장 중" : `${rows.length}문장 저장하기`}
                  </Button>
                </div>
              }
            >
              <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                <label className="flex items-center gap-2 text-sm font-medium">
                  볼 문장
                  <NativeSelect
                    value={view}
                    onChange={(event) => setView(event.target.value)}
                    className="w-60"
                  >
                    <option value="flagged">확인할 문장 ({flagged.length})</option>
                    <option value="excluded">출제에서 뺄 문장 ({excluded.length})</option>
                    {units.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit} ({rows.filter((row) => row.unit === unit).length}문장)
                      </option>
                    ))}
                  </NativeSelect>
                </label>
                <p className="text-sm">
                  확인할 내용이 있어도 맞는 문장이면 그대로 저장할 수 있습니다. 정답에 쓸 영어
                  표현이 문제에 그대로 있는 문장은 처음부터 출제에서 뺍니다. 이름은 영어여도 냅니다.
                </p>
              </div>
              <DataTable>
                <thead>
                  <tr>
                    <Th className="w-16">단원</Th>
                    <Th>한국어 문제</Th>
                    <Th>영어 정답</Th>
                    <Th>출제 제외</Th>
                    <Th>
                      <span className="sr-only">빼기</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((row) => {
                    const issues = issuesOf(row);
                    const name = row.korean || row.english;
                    return (
                      <tr key={row.line} className={cn(issues.length > 0 && "bg-notice")}>
                        <Td className="tabular-nums">{row.unit}</Td>
                        <Td className="min-w-72 py-2 align-top">
                          <Input
                            aria-label={`${name} 한국어 문제`}
                            value={row.korean}
                            onChange={(event) => change(row.line, { korean: event.target.value })}
                          />
                          {issues.length > 0 && (
                            <p className="mt-1 text-sm font-medium whitespace-normal text-notice-foreground">
                              {issues.join(" · ")}
                            </p>
                          )}
                        </Td>
                        <Td className="min-w-72 py-2 align-top">
                          <Input
                            aria-label={`${name} 영어 정답`}
                            value={row.english}
                            onChange={(event) => change(row.line, { english: event.target.value })}
                          />
                        </Td>
                        <Td>
                          <label className="flex min-h-11 min-w-11 items-center justify-center">
                            <input
                              type="checkbox"
                              aria-label={`${name} 출제 제외`}
                              checked={row.excluded}
                              onChange={(event) =>
                                change(row.line, { excluded: event.target.checked })
                              }
                              className="size-5 accent-primary"
                            />
                          </label>
                        </Td>
                        <Td>
                          <Button
                            variant="outline"
                            aria-label={`${name} 빼기`}
                            onClick={() => setRows(rows.filter((other) => other.line !== row.line))}
                          >
                            빼기
                          </Button>
                        </Td>
                      </tr>
                    );
                  })}
                  {shown.length === 0 && (
                    <EmptyRow colSpan={5}>
                      {view === "flagged"
                        ? "이상한 문장이 없습니다. 그대로 저장해도 됩니다."
                        : "해당하는 문장이 없습니다."}
                    </EmptyRow>
                  )}
                </tbody>
              </DataTable>
            </Section>
          )}
        </>
      )}
    </div>
  );
}
