"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FileInput } from "@/components/app/file-input";
import { SaveMessage } from "@/components/app/form";
import { Card } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { readFailure } from "@/components/app/use-reader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Area } from "@/lib/textbooks/areas";
import { bodySummary, type BodyPage } from "@/lib/textbooks/body";
import { nameFromFile, repeatedNames } from "@/lib/textbooks/name";
import { isPdf, readBookFile } from "@/lib/textbooks/read-file";
import { uploadOriginal } from "@/lib/upload";
import { cn } from "@/lib/utils";
import { createTextbook } from "../actions";

type Status = "waiting" | "reading" | "done" | "error";
type Book = {
  key: string;
  file: File;
  name: string;
  status: Status;
  /** 진행한 쪽수, 읽은 결과, 또는 실패한 까닭. */
  note: string | null;
  /** 등록한 교재. */
  id: string | null;
};

const STATUS: Record<Status, { label: string; className: string }> = {
  waiting: { label: "대기", className: "bg-muted text-secondary-foreground" },
  reading: { label: "읽는 중", className: "bg-notice text-notice-foreground" },
  done: { label: "완료", className: "bg-success text-success-foreground" },
  error: { label: "오류", className: "border border-destructive text-destructive" },
};

/** 고른 PDF를 한 권씩 읽어 등록한다. 한 권이 실패해도 나머지는 이어서 올린다. */
export function UploadBooks({ area, names }: { area: Area; names: string[] }) {
  const id = useId();
  const [books, setBooks] = useState<Book[]>([]);
  const [running, setRunning] = useState(false);
  const [over, setOver] = useState(false);
  const [skipped, setSkipped] = useState<string | null>(null);
  // 저장만 실패한 책을 다시 읽지 않게 읽은 글을 둔다.
  const read = useRef(new Map<string, BodyPage[]>());
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const left = books.filter((book) => book.status !== "done");
  const failed = books.filter((book) => book.status === "error");
  const finished = books.length - left.length;
  // 방금 등록한 책도 names에 들어오므로 남은 책만 견준다.
  const repeated = repeatedNames(
    left.map((book) => book.name),
    names,
  );
  const blocked = left.some((book, index) => !book.name.trim() || repeated[index]);

  const update = (key: string, change: Partial<Book>) =>
    setBooks((before) => before.map((book) => (book.key === key ? { ...book, ...change } : book)));

  function add(files: File[]) {
    const pdfs = files.filter(isPdf);
    setSkipped(
      pdfs.length < files.length
        ? `PDF가 아닌 파일 ${files.length - pdfs.length}개는 뺐습니다. PDF로 저장해서 다시 골라 주세요.`
        : null,
    );
    setBooks((before) => {
      const known = new Set(before.map((book) => book.key));
      const added = pdfs.flatMap((file): Book[] => {
        const key = `${file.name}|${file.size}`;
        if (known.has(key)) return [];
        known.add(key);
        return [
          { key, file, name: nameFromFile(file.name), status: "waiting", note: null, id: null },
        ];
      });
      return [...before, ...added].sort((a, b) =>
        a.name.localeCompare(b.name, "ko", { numeric: true }),
      );
    });
  }

  async function upload({ key, file, name }: Book) {
    update(key, { status: "reading", note: "파일을 여는 중" });
    try {
      const pages =
        read.current.get(key) ??
        (await readBookFile(file, (done, total) => {
          if (alive.current) update(key, { note: `${done} / ${total}쪽` });
        }));
      read.current.set(key, pages);
      if (!alive.current) return;
      update(key, { note: "저장하는 중" });
      const original = await uploadOriginal(file);
      const saved = original.ok
        ? await createTextbook({ area, name, pages, file: original.data })
        : original;
      if (!saved.ok) return update(key, { status: "error", note: saved.message });
      read.current.delete(key);
      update(key, { status: "done", note: bodySummary(pages), id: saved.data });
    } catch (reason) {
      update(key, { status: "error", note: readFailure(reason) });
    }
  }

  async function start(targets: Book[]) {
    setRunning(true);
    setSkipped(null);
    for (const { key } of targets) update(key, { status: "waiting", note: null });
    for (const book of targets) {
      if (!alive.current) return;
      await upload(book);
    }
    setRunning(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <div
          onDragOver={(event) => {
            event.preventDefault();
            if (!running) setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setOver(false);
            if (!running) add([...event.dataTransfer.files]);
          }}
          className={cn(
            "flex flex-col gap-1.5 rounded-lg border border-dashed border-input p-5",
            over && "border-gold bg-secondary",
          )}
        >
          <Label htmlFor={id}>교재 PDF</Label>
          <FileInput
            id={id}
            accept=".pdf"
            multiple
            disabled={running}
            aria-describedby={`${id}-hint`}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              // 뺀 파일을 다시 고를 수 있게 비운다.
              event.target.value = "";
              add(files);
            }}
          />
          <p id={`${id}-hint`} className="text-sm text-muted-foreground">
            여러 개를 한꺼번에 고르거나 이 칸으로 끌어다 놓아 주세요.
          </p>
        </div>
        <div className="mt-3 empty:hidden">
          <SaveMessage error={skipped} />
        </div>
      </Card>

      {books.length > 0 && (
        <section aria-label="올릴 교재" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="font-medium tabular-nums">
              {books.length}권 중 {finished}권 완료
              {failed.length > 0 && ` · 오류 ${failed.length}권`}
            </p>
            {left.length > 0 && (
              <Button size="lg" disabled={running || blocked} onClick={() => void start(left)}>
                {running
                  ? "올리는 중"
                  : failed.length === left.length
                    ? `실패한 ${failed.length}권 다시 시도하기`
                    : `${left.length}권 올리기`}
              </Button>
            )}
          </div>
          <progress
            aria-label="전체 진행"
            value={finished}
            max={books.length}
            className="h-2 w-full overflow-hidden rounded-full bg-border accent-gold [&::-moz-progress-bar]:bg-gold [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-gold"
          />
          {running && (
            <p className="rounded-md bg-notice px-3 py-2 text-sm text-notice-foreground">
              다 끝날 때까지 이 화면을 닫거나 다른 메뉴로 옮기지 마세요. 본문이 그림으로 된 책은 한
              권에 1분쯤 걸립니다.
            </p>
          )}
          <ul className="rounded-xl border bg-card">
            {books.map((book, index) => {
              const status = STATUS[book.status];
              const at = left.indexOf(book);
              const problem =
                running || at < 0
                  ? null
                  : !book.name.trim()
                    ? "교재 이름을 적어 주세요."
                    : repeated[at]
                      ? "같은 이름의 교재가 이미 있습니다. 이름을 바꾸거나 목록에서 빼 주세요."
                      : null;
              return (
                <li
                  key={book.key}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border-soft px-4 py-3 last:border-0"
                >
                  <span
                    className={cn(
                      "flex h-8 w-20 shrink-0 items-center justify-center rounded-full text-sm font-medium",
                      status.className,
                    )}
                  >
                    {status.label}
                  </span>
                  <div className="min-w-60 flex-1">
                    {book.id ? (
                      <TermLink href={`/textbooks/${book.id}`}>{book.name}</TermLink>
                    ) : (
                      <Input
                        aria-label={`${book.file.name}의 교재 이름`}
                        aria-invalid={problem !== null}
                        aria-describedby={`${id}-${index}`}
                        value={book.name}
                        maxLength={100}
                        disabled={running}
                        autoComplete="off"
                        onChange={(event) => update(book.key, { name: event.target.value })}
                      />
                    )}
                    <p className="mt-1 text-sm break-all text-muted-foreground">
                      {book.file.name.normalize("NFC")}
                    </p>
                    <p
                      id={`${id}-${index}`}
                      className={cn(
                        "text-sm tabular-nums empty:hidden",
                        (problem || book.status === "error") && "text-destructive",
                      )}
                    >
                      {problem ?? book.note}
                    </p>
                  </div>
                  {!running && !book.id && (
                    <Button
                      variant="outline"
                      aria-label={`${book.name || book.file.name} 빼기`}
                      onClick={() => {
                        read.current.delete(book.key);
                        setBooks((before) => before.filter((item) => item.key !== book.key));
                      }}
                    >
                      빼기
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
