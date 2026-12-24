"use client";
/* eslint-disable @next/next/no-img-element -- 브라우저 안에서 그린 그림이라 최적화할 파일이 없다. */

import { useEffect, useState } from "react";
import { Section } from "@/components/app/page-layout";
import { OutputButtons } from "@/components/print/output-buttons";
import { Paper, PaperStack, PrintHelp } from "@/components/print/paper";
import {
  drawPages,
  makeOfficial,
  measureOfficial,
  overlapping,
  type PageImage,
} from "@/lib/pdf/official";
import type { HeaderOptions } from "@/lib/pdf/header";
import { cn } from "@/lib/utils";

type Made = { pdf: Uint8Array; images: PageImage[]; overlapped: number[] };

/** 올린 원본에 머리글을 얹어 보여준다. 미리보기, 인쇄, PDF가 모두 같은 파일에서 나온다. */
export function PaperPreview({
  source,
  fileName,
  logo,
  schoolName,
  nameFields,
  shrink,
}: HeaderOptions & { source: string; fileName: string; logo: string }) {
  const [made, setMade] = useState<Made | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let images: PageImage[] = [];
    const clear = () => images.forEach((image) => URL.revokeObjectURL(image.url));
    async function make() {
      const response = await fetch(source);
      if (!response.ok) throw new Error(`file ${response.status}`);
      const original = new Uint8Array(await response.arrayBuffer());
      const [pdf, pages] = await Promise.all([
        makeOfficial(original, { schoolName, nameFields, shrink }, logo),
        measureOfficial(original),
      ]);
      if (cancelled) return;
      images = await drawPages(pdf);
      if (cancelled) clear();
      else setMade({ pdf, images, overlapped: overlapping(pages, shrink) });
    }
    make().catch((error) => {
      console.error(error);
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      clear();
    };
  }, [source, logo, schoolName, nameFields, shrink]);

  const overlapped = made?.overlapped ?? [];
  return (
    <>
      <div className="mb-9 print:hidden">
        <Section
          title="인쇄 전 점검"
          action={
            <OutputButtons
              printLabel="인쇄하기"
              ready={made !== null || failed}
              disabled={failed}
              files={() => [{ name: fileName, papers: made!.pdf }]}
              zipName={fileName}
            />
          }
        >
          <p
            role="status"
            className={cn(
              "rounded-xl border px-5 py-4",
              failed || overlapped.length > 0
                ? "border-notice-border bg-notice"
                : made
                  ? "bg-success font-medium text-success-foreground"
                  : "bg-card",
            )}
          >
            {failed
              ? "시험지 파일을 열지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요."
              : !made
                ? "미리보기를 준비하고 있습니다."
                : overlapped.length > 0
                  ? `머리글이 시험지 글자와 겹치는 쪽이 있습니다: ${overlapped.join(", ")}쪽. [수정]에서 ‘시험지를 조금 줄여서 머리글 자리 만들기’를 켜 주세요.`
                  : `${made.images.length}쪽 모두 머리글이 시험지 글자와 겹치지 않습니다.`}
          </p>
          <PrintHelp size="A4" pdf="지금 보이는 시험지를 파일 하나로 저장합니다." />
        </Section>
      </div>
      {made && (
        <PaperStack size="A4">
          {made.images.map((image, index) => (
            <Paper
              key={image.url}
              id={String(index + 1)}
              size="A4"
              landscape={image.landscape}
              label={`시험지 ${index + 1}쪽`}
            >
              <img
                src={image.url}
                alt={`시험지 ${index + 1}쪽`}
                className="block"
                style={{ width: image.landscape ? "297mm" : "210mm" }}
              />
            </Paper>
          ))}
        </PaperStack>
      )}
    </>
  );
}
