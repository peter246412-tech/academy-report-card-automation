"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { downloadPdfs, type PdfFile } from "@/lib/pdf/download";

/** 모든 출력 화면에 두는 [인쇄하기]와 [PDF 내려받기]. 미리보기에 보이는 종이를 그대로 쓴다. */
export function OutputButtons({
  printLabel,
  ready,
  disabled,
  files,
  zipName,
}: {
  printLabel: string;
  /** 글꼴과 그림을 다 불러왔는지. */
  ready: boolean;
  disabled: boolean;
  /** 누를 때 화면에서 종이를 모은다. */
  files: () => PdfFile[];
  zipName: string;
}) {
  const [progress, setProgress] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function download() {
    setFailed(false);
    setProgress("PDF 만드는 중");
    try {
      const list = files();
      await downloadPdfs(list, zipName, (done) => {
        if (list.length > 1) setProgress(`PDF 만드는 중 (${done + 1}/${list.length})`);
      });
    } catch {
      setFailed(true);
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap gap-2.5">
        <Button
          size="lg"
          variant="outline"
          disabled={!ready || disabled || progress !== null}
          onClick={download}
        >
          {progress ?? "PDF 내려받기"}
        </Button>
        <Button
          size="lg"
          disabled={!ready || disabled || progress !== null}
          onClick={() => window.print()}
        >
          {ready ? printLabel : "준비 중"}
        </Button>
      </div>
      {failed && (
        <p role="alert" className="max-w-md text-sm font-medium text-destructive">
          PDF를 만들지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요. 계속 안 되면
          [인쇄하기]를 누르고 프린터 대신 ‘PDF로 저장’을 골라 주세요.
        </p>
      )}
    </div>
  );
}

/** 인쇄에서 빠지지 않는 종이를 화면 순서대로 모은다. */
export function printedPapers(root: HTMLElement | null): HTMLElement[] {
  return [...(root?.querySelectorAll<HTMLElement>("[data-paper]:not([data-skip])") ?? [])];
}
