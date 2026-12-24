"use client";

import { useEffect, useRef, useState } from "react";
import { Section } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { OutputButtons, printedPapers } from "@/components/print/output-buttons";
import { Paper, PaperStack, PrintHelp } from "@/components/print/paper";
import type { OutputSettings } from "@/lib/config/output";
import type { PrintCheck, Report } from "@/lib/report-output";
import { cn } from "@/lib/utils";
import { ReportSheet, type SheetFrame } from "./report-sheet";
import "./report.css";

/** 코멘트 글자 크기(pt). 한 장에 들어갈 때까지 차례로 줄인다. */
const SIZES = [11, 10.5, 10, 9.5, 9, 8.5, 8, 7.5, 7];
const SMALL = 9;
/** 브라우저 인쇄에서 줄 높이가 조금 달라져도 잘리지 않게 남겨 두는 여유(px). */
const SPARE = 4;
/** 한 장에 들어가는 가장 큰 글자 크기를 적용하고 돌려준다. 가장 작게 해도 넘치면 null. */
function fit(sheet: HTMLElement): number | null {
  const body = sheet.querySelector<HTMLElement>("[data-report-body]")!;
  for (const size of SIZES) {
    sheet.style.setProperty("--comment-size", `${size}pt`);
    if (body.scrollHeight <= body.clientHeight) {
      const last = body.lastElementChild!.getBoundingClientRect().bottom;
      if (body.getBoundingClientRect().bottom - last >= SPARE) return size;
    }
  }
  return null;
}

export function ReportPrint({
  reports,
  frame,
  paper,
  checks,
  awardsConfirmed,
  path,
  awardsHref,
  fileNames,
  zipName,
}: {
  reports: Report[];
  frame: SheetFrame;
  paper: OutputSettings["paper"];
  checks: PrintCheck[];
  awardsConfirmed: boolean;
  /** 성적 입력 화면 주소. */
  path: string;
  awardsHref: string;
  /** 성적표마다 PDF 파일 이름. */
  fileNames: Record<string, string>;
  zipName: string;
}) {
  const sheets = useRef<HTMLDivElement>(null);
  const [fitted, setFitted] = useState<{
    reports: Report[];
    sizes: Record<string, number | null>;
  } | null>(null);
  const ready = fitted?.reports === reports;

  useEffect(() => {
    let cancelled = false;
    async function measure() {
      const root = sheets.current;
      if (!root) return;
      // 한글 글꼴과 로고를 다 불러온 뒤에 재야 실제 인쇄와 같다.
      await Promise.all(
        [...root.querySelectorAll("img")].map((img) => img.decode().catch(() => {})),
      );
      await document.fonts.ready;
      if (cancelled) return;
      const sizes = Object.fromEntries(
        [...root.querySelectorAll<HTMLElement>("[data-paper]")].map((item) => [
          item.dataset.paper!,
          fit(item.querySelector<HTMLElement>(".report")!),
        ]),
      );
      setFitted({ reports, sizes });
    }
    void measure();
    return () => {
      cancelled = true;
    };
  }, [reports, paper, frame]);

  const sizeOf = (report: Report) => (ready ? fitted.sizes[report.cardId] : undefined);
  const overflowing = reports.filter((report) => sizeOf(report) === null);
  const small = reports.filter((report) => (sizeOf(report) ?? SMALL) < SMALL);
  const printable = reports.length - overflowing.length;
  const notices = [
    ...(overflowing.length > 0
      ? [
          {
            key: "overflow",
            label: "코멘트가 너무 길어 한 장에 들어가지 않아 인쇄에서 빠지는 학생",
            students: overflowing.map((report) => report.studentName),
          },
        ]
      : []),
    ...(small.length > 0
      ? [
          {
            key: "small",
            label: "코멘트가 길어 글자가 작게 인쇄되는 학생",
            students: small.map((report) => `${report.studentName}(${sizeOf(report)}pt)`),
          },
        ]
      : []),
    ...checks,
  ];
  const clean = notices.length === 0 && awardsConfirmed;

  return (
    <>
      <div className="mb-9 print:hidden">
        <Section
          title="인쇄 전 점검"
          action={
            <OutputButtons
              printLabel={`${printable}장 인쇄하기`}
              ready={ready}
              disabled={printable === 0}
              files={() =>
                printedPapers(sheets.current).map((item) => ({
                  name: fileNames[item.dataset.paper!],
                  papers: [item],
                }))
              }
              zipName={zipName}
            />
          }
        >
          <div
            role="status"
            className={cn(
              "rounded-xl border px-5 py-4",
              !ready ? "bg-card" : clean ? "bg-success" : "border-notice-border bg-notice",
            )}
          >
            {!ready ? (
              <p>성적표를 준비하고 있습니다.</p>
            ) : clean ? (
              <p className="font-medium text-success-foreground">빠진 내용이 없습니다.</p>
            ) : (
              <>
                <dl className="flex flex-col gap-2.5">
                  {notices.map((notice) => (
                    <div key={notice.key}>
                      <dt className="font-semibold">
                        {notice.label} {notice.students.length}명
                      </dt>
                      <dd className="text-sm">{notice.students.join(", ")}</dd>
                    </div>
                  ))}
                  {!awardsConfirmed && (
                    <div>
                      <dt className="font-semibold">시상 미확정</dt>
                      <dd className="text-sm">이 반은 아직 시상을 확정하지 않았습니다.</dd>
                    </div>
                  )}
                </dl>
                <p className="mt-3 flex flex-wrap items-center gap-x-5 text-sm">
                  이대로도 인쇄하거나 내려받을 수 있습니다.
                  {notices.length > 0 && (
                    <TermLink href={path} className="inline-flex min-h-10 items-center">
                      성적 입력에서 고치기
                    </TermLink>
                  )}
                  {!awardsConfirmed && (
                    <TermLink href={awardsHref} className="inline-flex min-h-10 items-center">
                      시상 확정하러 가기
                    </TermLink>
                  )}
                </p>
              </>
            )}
          </div>
          <PrintHelp
            size={paper}
            pdf={
              reports.length > 1
                ? "학생마다 파일을 1개씩 만들어 zip 파일 하나로 묶어 줍니다."
                : "이 학생의 성적표를 파일로 저장합니다."
            }
          />
        </Section>
      </div>

      <PaperStack ref={sheets} size={paper}>
        {reports.map((report) => (
          <Paper
            key={report.cardId}
            id={report.cardId}
            size={paper}
            label={`${report.studentName} 성적표`}
            skip={sizeOf(report) === null}
          >
            <ReportSheet report={report} frame={frame} />
          </Paper>
        ))}
      </PaperStack>
    </>
  );
}
