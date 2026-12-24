"use client";

import { useEffect, useRef, useState } from "react";
import { SaveMessage, useSave } from "@/components/app/form";
import { Section } from "@/components/app/page-layout";
import { OutputButtons, printedPapers } from "@/components/print/output-buttons";
import { PaperStack, PrintHelp } from "@/components/print/paper";
import { cn } from "@/lib/utils";
import { numbers } from "@/lib/writing/paper";
import type { SheetStudent, TestReview } from "@/lib/writing/sheets";
import { replaceOneQuestion } from "../../actions";
import { AnswerSheets, TestSheets } from "./sheets";
import "./sheets.css";

export type PrintStudent = Omit<SheetStudent, "questions"> & { lines: string[] };
type Measured = {
  students: PrintStudent[];
  /** 정한 자리에 다 들어가지 않는 학생. */
  overflowing: string[];
  /** 한 줄을 넘는 문항 번호. */
  wrapped: Record<string, number[]>;
};

/** 글꼴을 불러온 뒤, 문장이 길어 양식이 깨진 곳을 찾는다. 글자는 줄이지 않는다. */
function measure(root: HTMLElement): Omit<Measured, "students"> {
  const overflowing = new Set<string>();
  const wrapped: Measured["wrapped"] = {};
  for (const area of root.querySelectorAll<HTMLElement>("[data-area]")) {
    if (area.scrollHeight > area.clientHeight + 1) overflowing.add(area.dataset.area!);
  }
  for (const item of root.querySelectorAll<HTMLElement>("[data-question]")) {
    const lineHeight = parseFloat(getComputedStyle(item).lineHeight);
    if (item.offsetHeight > lineHeight * 1.5) {
      const [id, number] = item.dataset.question!.split("|");
      (wrapped[id] ??= []).push(Number(number));
    }
  }
  return { overflowing: [...overflowing], wrapped };
}

export function SheetPrint({
  sheet,
  fileName,
  students,
  blocked,
  changed,
  logo,
  editable,
}: {
  sheet: "test" | "key";
  fileName: string;
  students: PrintStudent[];
  blocked: TestReview["blocked"];
  changed: TestReview["changed"];
  logo?: string;
  editable: boolean;
}) {
  const papers = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<Measured | null>(null);
  const { pending, error, notice, save } = useSave();
  const ready = measured?.students === students;

  useEffect(() => {
    let cancelled = false;
    const root = papers.current;
    if (!root) return;
    void Promise.all([
      document.fonts.ready,
      ...[...root.querySelectorAll("img")].map((image) => image.decode().catch(() => {})),
    ]).then(() => {
      if (!cancelled) setMeasured({ students, ...measure(root) });
    });
    return () => {
      cancelled = true;
    };
  }, [students]);

  const nameOf = (id: string) => students.find((student) => student.id === id)?.name ?? "";
  const overflowing = ready ? measured.overflowing : [];
  const wrapped = ready && sheet === "test" ? Object.entries(measured.wrapped) : [];
  const printable = students.length - overflowing.length;
  const clean = blocked.length + changed.length + overflowing.length + wrapped.length === 0;

  function replace(student: PrintStudent, index: number) {
    save(
      () => replaceOneQuestion(student.id, student.updatedAt, index),
      () => `${student.name} ${index + 1}번 문항을 바꿨습니다. 채점지도 함께 바뀌었습니다.`,
    );
  }

  return (
    <>
      <div className="mb-9 print:hidden">
        <Section
          title="인쇄 전 점검"
          action={
            <OutputButtons
              printLabel={`${printable}명 인쇄하기`}
              ready={ready}
              disabled={pending || printable === 0}
              files={() => [{ name: fileName, papers: printedPapers(papers.current) }]}
              zipName={fileName}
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
              <p>미리보기를 준비하고 있습니다.</p>
            ) : clean ? (
              <p className="font-medium text-success-foreground">
                학생마다 25문항, 단원별 문항 수, 중복, 원문, 번호를 확인했습니다. 문제가 없습니다.
              </p>
            ) : (
              <dl className="flex flex-col gap-2.5">
                {overflowing.length > 0 && (
                  <Notice
                    title={`문장이 길어 양식을 벗어나 인쇄에서 빠지는 학생 ${overflowing.length}명`}
                  >
                    {overflowing.map(nameOf).join(", ")}.{" "}
                    {sheet === "test"
                      ? "긴 문항 옆의 [바꾸기]를 눌러 다른 문장으로 바꿔 주세요."
                      : "문장 은행에서 긴 정답을 확인해 주세요."}
                  </Notice>
                )}
                {wrapped.length > 0 && (
                  <Notice title="한 줄에 들어가지 않아 두 줄로 인쇄되는 문항">
                    {wrapped.map(([id, list]) => `${nameOf(id)} ${numbers(list)}`).join(", ")}
                  </Notice>
                )}
                {blocked.length > 0 && (
                  <Notice title={`출제하지 못해 인쇄에서 빠지는 학생 ${blocked.length}명`}>
                    {blocked.map((item) => `${item.className} ${item.name}`).join(", ")}. 이유는
                    [출제 확인하기]에 있습니다.
                  </Notice>
                )}
                {changed.length > 0 && (
                  <Notice
                    title={`출제한 뒤 문장 은행에서 고친 문장이 있는 학생 ${changed.length}명`}
                  >
                    {changed.map((item) => `${item.name} ${item.numbers}`).join(", ")}. 출제할 때의
                    문장으로 인쇄됩니다.
                  </Notice>
                )}
              </dl>
            )}
          </div>
          <PrintHelp size="A4" pdf="지금 보이는 학생을 파일 하나로 저장합니다." />
          {sheet === "test" && editable && students.length > 0 && (
            <p className="mt-2 text-sm">
              마음에 들지 않는 문항은 오른쪽 [바꾸기]를 누르면 같은 단원의 다른 문장으로 바뀝니다.
              채점지도 함께 바뀌고, 이 버튼은 인쇄되지 않습니다.
            </p>
          )}
          <div className="sticky top-2 z-10 mt-3 empty:hidden">
            <SaveMessage error={error} notice={notice} />
          </div>
        </Section>
      </div>
      {students.length === 0 ? (
        <p className="rounded-xl border bg-card px-6 py-10 text-center print:hidden">
          인쇄할 학생이 없습니다. [출제 확인하기]에서 먼저 출제해 주세요.
        </p>
      ) : (
        <PaperStack ref={papers} size="A4">
          {sheet === "test" ? (
            <TestSheets
              students={students}
              skipped={overflowing}
              logo={logo}
              onReplace={editable ? replace : undefined}
              pending={pending}
            />
          ) : (
            <AnswerSheets students={students} skipped={overflowing} />
          )}
        </PaperStack>
      )}
    </>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-semibold">{title}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}
