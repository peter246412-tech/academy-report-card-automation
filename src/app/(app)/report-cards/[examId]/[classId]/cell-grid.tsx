"use client";

import { useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from "react";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { StudentStatusLabel } from "@/components/app/student-status";
import { formatDateTime } from "@/lib/dates";
import type { CellField, ReportCardRow } from "@/lib/report-cards";
import { cn } from "@/lib/utils";
import type { Cells } from "./use-cells";

export type GridColumn = {
  field: CellField;
  label: string;
  className: string;
  /** 있으면 고르는 칸이다. */
  options?: { value: string; label: string }[];
  footer?: ReactNode;
  /** 비어 있으면 미입력으로 표시한다. */
  required?: boolean;
  /** 고칠 권한이 없거나 잠긴 칸. */
  readOnly?: boolean;
  /** 이 학생에게는 해당하지 않는 칸. 입력하지 않는다. */
  notApplicable?: (card: ReportCardRow) => boolean;
};

const CONTROL =
  "h-10 w-full rounded-md border border-input bg-card px-2 text-base outline-none focus-visible:border-gold focus-visible:ring-3 focus-visible:ring-gold/30 disabled:text-foreground disabled:opacity-100 max-md:h-11 md:text-sm";

/** 엑셀처럼 움직이는 입력 표. 방향키·Enter로 이동하고 엑셀에서 복사한 여러 칸을 붙여넣는다. */
export function CellGrid({
  cards,
  columns,
  cells,
  extra,
}: {
  cards: ReportCardRow[];
  columns: GridColumn[];
  cells: Cells;
  /** 이름 옆에 보여줄 정보. */
  extra?: { label: string; render: (card: ReportCardRow) => ReactNode };
}) {
  const body = useRef<HTMLTableSectionElement>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const position = (target: EventTarget) => {
    const { row, col } = (target as HTMLElement).dataset;
    return row === undefined || col === undefined ? null : { row: Number(row), col: Number(col) };
  };

  function focusCell(row: number, col: number): boolean {
    const next = body.current?.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${col}"]`);
    next?.focus();
    return Boolean(next);
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const at = position(event.target);
    if (!at || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey)
      return;
    const input = event.target instanceof HTMLInputElement ? event.target : null;
    // 글자 사이에 커서가 있을 때 좌우 방향키는 글자 안에서 움직인다.
    const all = input && input.selectionStart === 0 && input.selectionEnd === input.value.length;
    const atStart = !input || all || (input.selectionStart === 0 && input.selectionEnd === 0);
    const atEnd = !input || all || input.selectionStart === input.value.length;
    const step =
      event.key === "Enter"
        ? [event.shiftKey ? -1 : 1, 0]
        : event.key === "ArrowDown" && input
          ? [1, 0]
          : event.key === "ArrowUp" && input
            ? [-1, 0]
            : event.key === "ArrowLeft" && !event.shiftKey && atStart
              ? [0, -1]
              : event.key === "ArrowRight" && !event.shiftKey && atEnd
                ? [0, 1]
                : null;
    if (!step) return;
    event.preventDefault();
    // '해당 없음'처럼 입력하지 않는 칸은 건너뛴다.
    let [row, col] = [at.row + step[0], at.col + step[1]];
    while (cards[row] && columns[col] && !focusCell(row, col)) {
      row += step[0];
      col += step[1];
    }
  }

  function onPaste(event: ClipboardEvent<HTMLElement>) {
    const at = position(event.target);
    const text = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
    const isSelect = event.target instanceof HTMLSelectElement;
    if (!at || columns[at.col].readOnly || (!isSelect && !/[\t\n]/.test(text.replace(/\n$/, ""))))
      return;
    event.preventDefault();
    const skipped: string[] = [];
    const changes = text
      .replace(/\n$/, "")
      .split("\n")
      .flatMap((line, i) =>
        line.split("\t").flatMap((value, j) => {
          const card = cards[at.row + i];
          const column = columns[at.col + j];
          if (!card || !column) return [];
          if (column.readOnly || column.notApplicable?.(card)) return [];
          if (!column.options) return [{ card, field: column.field, text: value.trim() }];
          const option = column.options.find(
            (item) =>
              item.label.toLowerCase() === value.trim().toLowerCase() ||
              (!value.trim() && !item.value),
          );
          if (option) return [{ card, field: column.field, text: option.value }];
          skipped.push(value.trim());
          return [];
        }),
      );
    cells.setCells(changes);
    setPasteNotice(
      skipped.length > 0
        ? `고를 수 없는 값 ${skipped.length}개는 붙여넣지 않았습니다 (${skipped.slice(0, 3).join(", ")})`
        : null,
    );
  }

  return (
    <>
      <p role="status" className="mb-3 text-sm text-notice-foreground empty:hidden">
        {pasteNotice}
      </p>
      <DataTable onKeyDown={onKeyDown} onPaste={onPaste}>
        <thead>
          <tr>
            <Th className="sticky left-0 z-10 bg-card">이름</Th>
            {extra && <Th>{extra.label}</Th>}
            {columns.map((column) => (
              <Th key={column.field} className="px-1">
                {column.label}
              </Th>
            ))}
            <Th className="pl-4">마지막 수정</Th>
          </tr>
        </thead>
        <tbody ref={body}>
          {cards.map((card, row) => (
            <tr key={card.id}>
              <Td className="sticky left-0 z-10 bg-card pr-3 font-medium">
                {card.student_name}
                {card.student_status !== "enrolled" && (
                  <span className="ml-1.5">
                    <StudentStatusLabel status={card.student_status} />
                  </span>
                )}
              </Td>
              {extra && <Td>{extra.render(card)}</Td>}
              {columns.map((column, col) => {
                if (column.notApplicable?.(card)) {
                  return (
                    <Td key={column.field} className="px-1 text-center">
                      해당 없음
                    </Td>
                  );
                }
                const text = cells.text(card, column.field);
                const issue = cells.issue(card, column.field);
                const missing = !text.trim() && column.required;
                const props = {
                  "aria-label": `${card.student_name} ${column.label}${missing ? " 미입력" : ""}`,
                  "aria-invalid": issue ? true : undefined,
                  "data-row": row,
                  "data-col": col,
                  value: text,
                  className: cn(
                    CONTROL,
                    column.readOnly && "bg-muted",
                    missing && "border-notice-border bg-notice",
                    issue &&
                      "border-notice-foreground bg-notice font-medium text-notice-foreground",
                  ),
                };
                const change = (value: string) =>
                  cells.setCells([{ card, field: column.field, text: value }]);
                return (
                  <Td key={column.field} className="px-1">
                    <div className={column.className}>
                      {column.options ? (
                        <select
                          {...props}
                          disabled={column.readOnly}
                          onChange={(event) => change(event.target.value)}
                        >
                          {column.options.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          {...props}
                          readOnly={column.readOnly}
                          autoComplete="off"
                          spellCheck={false}
                          maxLength={100}
                          onFocus={(event) => event.target.select()}
                          onChange={(event) => change(event.target.value)}
                          className={cn(
                            props.className,
                            column.field.startsWith("score.") && "text-center tabular-nums",
                          )}
                        />
                      )}
                    </div>
                  </Td>
                );
              })}
              <Td className="pl-4 text-secondary-foreground tabular-nums">
                {card.updated_by_name}
                <br />
                {formatDateTime(card.updated_at)}
              </Td>
            </tr>
          ))}
          {cards.length === 0 && (
            <EmptyRow colSpan={columns.length + (extra ? 3 : 2)}>
              보여줄 학생이 없습니다. [미입력만 보기]가 켜져 있으면 꺼 보세요.
            </EmptyRow>
          )}
        </tbody>
        {columns.some((column) => column.footer) && (
          <tfoot>
            <tr>
              <Th scope="row" className="sticky left-0 z-10 border-t bg-card">
                평균
              </Th>
              {extra && <Td className="border-border" />}
              {columns.map((column) => (
                <Td
                  key={column.field}
                  className="border-border px-1 text-center font-medium tabular-nums"
                >
                  {column.footer}
                </Td>
              ))}
              <Td className="border-border" />
            </tr>
          </tfoot>
        )}
      </DataTable>
    </>
  );
}
