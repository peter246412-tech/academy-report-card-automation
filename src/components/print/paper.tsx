import type { ReactNode, Ref } from "react";
import type { OutputSettings } from "@/lib/config/output";
import { cn } from "@/lib/utils";
import "./paper.css";

type PaperSize = OutputSettings["paper"];
// 양식은 A4로 만든다. B5(182×257mm)는 A4 모양을 그대로 줄인 크기와 거의 같다.
const SIZES = {
  A4: { width: 210, height: 297, zoom: 1 },
  B5: { width: 182, height: 257, zoom: 257 / 297 },
} as const;

/** 인쇄 미리보기. 화면이 좁으면 이 안에서만 가로로 움직인다. */
export function PaperStack({
  size,
  children,
  ref,
}: {
  size: PaperSize;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
}) {
  const { width, height } = SIZES[size];
  return (
    <section aria-label="미리보기">
      <style>{`@page { size: ${width}mm ${height}mm; margin: 0; }
@page landscape { size: ${height}mm ${width}mm; margin: 0; }`}</style>
      <h2 className="mb-3 font-heading text-xl font-semibold print:hidden">미리보기</h2>
      <div className="overflow-x-auto print:overflow-visible">
        <div ref={ref} className="flex w-fit flex-col gap-6 print:block">
          {children}
        </div>
      </div>
    </section>
  );
}

export function Paper({
  size,
  label,
  id,
  skip = false,
  landscape = false,
  children,
}: {
  size: PaperSize;
  label: string;
  id: string;
  /** 미리보기에는 보여주지만 인쇄하지 않는다. */
  skip?: boolean;
  /** 가로로 긴 종이. */
  landscape?: boolean;
  children: ReactNode;
}) {
  const { width, height, zoom } = SIZES[size];
  return (
    <div
      role="group"
      aria-label={label}
      data-paper={id}
      data-skip={skip || undefined}
      className={cn("paper", skip && "print:hidden")}
      style={
        landscape
          ? { width: `${height}mm`, height: `${width}mm`, page: "landscape" }
          : { width: `${width}mm`, height: `${height}mm` }
      }
    >
      <div style={{ zoom }}>{children}</div>
    </div>
  );
}

export function PrintHelp({ size, pdf }: { size: PaperSize; pdf: string }) {
  return (
    <p className="mt-3 text-sm">
      [인쇄하기]를 누르면 나오는 창에서 용지는 {size}, 배율은 100%로 두세요. [PDF 내려받기]는 {pdf}
    </p>
  );
}
