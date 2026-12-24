"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { FileInput, ReadStatus } from "@/components/app/file-input";
import { Field, SaveMessage, useSave } from "@/components/app/form";
import { Card } from "@/components/app/page-layout";
import { useReader } from "@/components/app/use-reader";
import { Button } from "@/components/ui/button";
import type { BodyPage } from "@/lib/textbooks/body";
import { splitText } from "@/lib/textbooks/body";
import { readPhotos } from "@/lib/textbooks/read-file";
import { uploadOriginal } from "@/lib/upload";
import { saveTextbookBody } from "../actions";
import { BookFileField } from "../file-field";

type Way = "file" | "text";

/** 본문 넣기. 파일은 통째로 바꾸고, 사진과 붙여넣은 글은 뒤에 더한다. */
export function AddBody({ bookId, pageCount }: { bookId: string; pageCount: number }) {
  const [way, setWay] = useState<Way | null>(pageCount === 0 ? "file" : null);
  const [notice, setNotice] = useState<string | null>(null);
  const ways: Record<Way, string> = {
    file: pageCount === 0 ? "PDF · Word 올리기" : "새 파일로 바꾸기",
    text: pageCount === 0 ? "사진 · 붙여넣기" : "사진 · 붙여넣기로 더하기",
  };
  const finish = (message: string) => {
    setWay(null);
    setNotice(message);
  };
  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="본문 넣는 방법" className="flex flex-wrap gap-2">
        {(["file", "text"] as const).map((item) => (
          <Button
            key={item}
            variant="outline"
            size="lg"
            aria-expanded={way === item}
            onClick={() => {
              setWay(way === item ? null : item);
              setNotice(null);
            }}
            className="aria-expanded:border-gold aria-expanded:bg-secondary"
          >
            {ways[item]}
          </Button>
        ))}
      </div>
      <SaveMessage error={null} notice={notice} />
      {way && (
        <Card>
          {way === "file" ? (
            <FromFile bookId={bookId} pageCount={pageCount} onDone={finish} />
          ) : (
            <FromText bookId={bookId} onDone={finish} />
          )}
        </Card>
      )}
    </div>
  );
}

type FormProps = { bookId: string; onDone: (notice: string) => void };

function FromFile({ bookId, pageCount, onDone }: FormProps & { pageCount: number }) {
  const [file, setFile] = useState<File | null>(null);
  const reader = useReader<BodyPage[]>();
  const { pending, error, save } = useSave();

  async function submit() {
    const uploaded = await uploadOriginal(file);
    if (!uploaded.ok) return uploaded;
    const saved = await saveTextbookBody({
      id: bookId,
      pages: reader.result ?? [],
      file: uploaded.data,
      append: false,
    });
    if (!saved.ok) return saved;
    onDone(`${saved.data}쪽을 저장했습니다.`);
    return { ok: true as const, data: undefined };
  }

  return (
    <div className="flex flex-col gap-4">
      <BookFileField
        label="교재 파일"
        reader={reader}
        file={file}
        disabled={pending}
        onFile={setFile}
      />
      <SaveMessage error={error} />
      {pageCount === 0 ? (
        <Button
          size="lg"
          disabled={pending || !reader.result}
          onClick={() => save(submit)}
          className="w-fit"
        >
          {pending ? "저장 중" : "본문 저장하기"}
        </Button>
      ) : (
        <ConfirmDialog
          trigger={
            <Button size="lg" disabled={!reader.result} className="w-fit">
              이 파일로 바꾸기
            </Button>
          }
          title="본문을 새 파일로 바꿀까요?"
          confirmLabel="바꾸기"
          onConfirm={submit}
        >
          지금 있는 본문 {pageCount}쪽과 고친 글, 원본 파일이 지워지고 새 파일의{" "}
          {reader.result?.length}쪽이 들어갑니다. 되돌릴 수 없습니다.
        </ConfirmDialog>
      )}
    </div>
  );
}

function FromText({ bookId, onDone }: FormProps) {
  const [text, setText] = useState("");
  const reader = useReader<string>();
  const { pending, error, save } = useSave();
  const busy = pending || reader.progress !== null;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save(
          () => saveTextbookBody({ id: bookId, pages: splitText(text), file: null, append: true }),
          (count) => onDone(`본문 뒤에 ${count}쪽을 더했습니다.`),
        );
      }}
    >
      <Field
        label="교재 사진 (붙여넣기만 할 때는 비워 두세요)"
        hint="여러 장이면 책 순서대로 골라 주세요. 읽은 글자는 아래 칸에 나옵니다."
      >
        {(id) => (
          <FileInput
            id={id}
            accept="image/*"
            multiple
            disabled={busy}
            onChange={(event) => {
              const photos = [...(event.target.files ?? [])];
              // 같은 사진을 다시 고를 수 있게 비운다.
              event.target.value = "";
              if (photos.length > 0)
                void reader.read(
                  (onProgress) => readPhotos(photos, onProgress),
                  (read) => setText((before) => [before.trim(), read].filter(Boolean).join("\n\n")),
                );
            }}
          />
        )}
      </Field>
      <ReadStatus
        progress={reader.progress}
        done={
          reader.result === null
            ? null
            : reader.result
              ? "사진을 다 읽었습니다. 틀린 글자가 있는지 책과 견주어 확인해 주세요."
              : "사진에서 영어 글을 찾지 못했습니다. 더 밝고 반듯하게 찍어 다시 골라 주세요."
        }
      />
      <Field
        label="본문"
        hint="‘Unit 3’이나 ‘Chapter 3’처럼 적은 줄이 있으면 거기에서 나눠 저장합니다."
      >
        {(id) => (
          <textarea
            id={id}
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={12}
            disabled={busy}
            spellCheck={false}
            className="w-full rounded-lg border border-input bg-card px-3.5 py-3 text-base leading-relaxed outline-none focus-visible:border-gold focus-visible:ring-3 focus-visible:ring-gold/30"
          />
        )}
      </Field>
      <SaveMessage error={error ?? reader.error} />
      <Button type="submit" size="lg" disabled={busy || !text.trim()} className="w-fit">
        {pending ? "저장 중" : "본문에 더하기"}
      </Button>
    </form>
  );
}
