"use client";

import { useId, useRef } from "react";
import { FileInput, ReadStatus } from "@/components/app/file-input";
import { SaveMessage } from "@/components/app/form";
import type { Reader } from "@/components/app/use-reader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { bodySummary, type BodyPage } from "@/lib/textbooks/body";
import { readBookFile } from "@/lib/textbooks/read-file";

/** PDF나 Word 파일을 고르면 바로 읽어 찾은 Unit을 보여준다. */
export function BookFileField({
  label,
  reader,
  file,
  disabled,
  onFile,
}: {
  label: string;
  reader: Reader<BodyPage[]>;
  file: File | null;
  disabled: boolean;
  onFile: (file: File | null) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);

  function open(next: File | null) {
    onFile(next);
    if (next) void reader.read((onProgress) => readBookFile(next, onProgress));
    else reader.reset();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        <div className="flex flex-wrap items-center gap-2">
          <FileInput
            id={id}
            ref={input}
            aria-describedby={`${id}-hint`}
            accept=".pdf,.docx,.doc,.hwp,.hwpx"
            disabled={disabled}
            onChange={(event) => open(event.target.files?.[0] ?? null)}
          />
          {file && (
            <Button
              variant="outline"
              size="lg"
              disabled={disabled}
              onClick={() => {
                input.current!.value = "";
                open(null);
              }}
            >
              파일 빼기
            </Button>
          )}
        </div>
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          한 권을 PDF나 Word(.docx) 파일 하나로 올려 주세요. 한글(HWP) 파일은 PDF로 저장해서 올려
          주세요.
        </p>
      </div>
      <ReadStatus
        progress={
          reader.progress &&
          `${reader.progress}. 본문이 그림으로 된 책은 1분쯤 걸리니 이 화면을 그대로 두세요.`
        }
        done={reader.result && `다 읽었습니다. ${bodySummary(reader.result)}.`}
      />
      <SaveMessage error={reader.error} />
    </div>
  );
}
