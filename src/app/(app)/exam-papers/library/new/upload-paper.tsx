"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileInput, ReadStatus } from "@/components/app/file-input";
import { Field, SaveMessage, useSave } from "@/components/app/form";
import { Card } from "@/components/app/page-layout";
import { useReader } from "@/components/app/use-reader";
import { Button } from "@/components/ui/button";
import { checkOfficial, overlapping, type MeasuredPage } from "@/lib/pdf/official";
import { ReadError } from "@/lib/pdf/open";
import type { Area } from "@/lib/textbooks/areas";
import { guessPaper } from "@/lib/textbooks/papers";
import { isPdf, MAX_FILE_MB } from "@/lib/textbooks/read-file";
import { uploadOriginal } from "@/lib/upload";
import { createExamPaper, type PaperInput } from "../actions";
import { PaperFields, rangeInput } from "../paper-fields";

/** 파일을 고르면 범위와 이름을 짐작해 채우고, 위 여백이 좁으면 줄이기를 켜 둔다. */
export function UploadPaper({ book }: { book: { id: string; name: string; area: Area } }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [paper, setPaper] = useState<PaperInput>({
    rangeKind: "unit",
    from: "",
    to: "",
    name: "",
    nameFields: "first",
    shrink: false,
  });
  const reader = useReader<MeasuredPage[]>();
  const { pending, error, save } = useSave();
  const pages = reader.result;
  const narrow = pages ? overlapping(pages, false).length : 0;

  function open(next: File | null) {
    setFile(next);
    if (!next) return reader.reset();
    const guess = guessPaper(next.name, book.name);
    setPaper((now) => ({
      ...now,
      // 직접 적은 내용은 그대로 둔다.
      ...(guess.range && !now.from && rangeInput(guess.range)),
      name: now.name || guess.name,
    }));
    void reader.read(
      async () => {
        if (!isPdf(next))
          throw new ReadError("PDF 파일만 올릴 수 있습니다. PDF로 저장해서 다시 골라 주세요.");
        if (next.size > MAX_FILE_MB * 1024 * 1024)
          throw new ReadError(`파일이 ${MAX_FILE_MB}MB보다 큽니다. 용량을 줄여서 올려 주세요.`);
        return checkOfficial(next);
      },
      (measured) =>
        setPaper((now) => ({ ...now, shrink: overlapping(measured, false).length > 0 })),
    );
  }

  async function create() {
    const uploaded = await uploadOriginal(file);
    if (!uploaded.ok) return uploaded;
    return createExamPaper(book.id, paper, uploaded.data!);
  }

  return (
    <Card>
      <form
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          save(create, (id) => router.push(`/exam-papers/library/${id}`));
        }}
      >
        <div className="flex flex-col gap-3">
          <Field label="공식 시험지 PDF">
            {(id) => (
              <FileInput
                id={id}
                accept=".pdf"
                required
                disabled={pending}
                onChange={(event) => open(event.target.files?.[0] ?? null)}
              />
            )}
          </Field>
          <ReadStatus
            progress={reader.progress}
            done={
              pages &&
              (narrow > 0
                ? `${pages.length}쪽을 확인했습니다. 위 여백이 좁은 쪽이 ${narrow}쪽 있어 시험지를 조금 줄입니다.`
                : `${pages.length}쪽을 확인했습니다. 위 여백에 머리글이 들어갑니다.`)
            }
          />
          <SaveMessage error={reader.error} />
        </div>
        <PaperFields area={book.area} value={paper} onChange={setPaper} showShrink={!!pages} />
        <SaveMessage error={error} />
        <Button type="submit" size="lg" disabled={pending || !pages} className="w-fit">
          {pending ? "저장 중" : "올리고 미리보기"}
        </Button>
      </form>
    </Card>
  );
}
