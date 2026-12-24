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
  /** 적을 때 고를 수 있게 보여줄 datalist의 id. */
  list?: string;
  footer?: ReactNode;
  /** 고칠 권한이 없거나 잠긴 칸. */
  readOnly?: boolean;
};

const CONTROL =
  "h-10 w-full rounded-md border border-input bg-card px-2 text-base outline-none focus-visible:border-gold focus-visible:ring-3 focus-visible:ring-gold/30 disabled:text-foreground disabled:opacity-100 max-md:h-11 md:text-sm";

// 브라우저 기본 화살표는 자리를 많이 차지해 "Need Improvement"가 잘린다.
const SELECT =
  "appearance-none truncate bg-[url('/chevron.svg')] bg-[length:0.75rem] bg-[position:right_0.125rem_center] bg-no-repeat pr-3.5 pl-1";

/** 엑셀처럼 움직이는 입력 표. 방향키·Enter로 이동하고 엑셀에서 복사한 여러 칸을 붙여넣는다. */
export function CellGrid({
  cards,
  columns,
  cells,
  extra,
  action,
}: {
  cards: ReportCardRow[];
  columns: GridColumn[];
  cells: Cells;
  /** 이름 옆에 보여줄 정보. */
  extra?: { label: string; render: (card: ReportCardRow) => ReactNode };
  /** 줄 끝에 두는 버튼. */
  action?: (card: ReportCardRow) => ReactNode;
}) {
  const body = useRef<HTMLTableSectionElement>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const focused = cards.find((card) => card.id === focusedId);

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
    // 초점을 둘 수 없는 칸은 건너뛴다.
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
          if (!card?.is_target || !column || column.readOnly) return [];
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
      <p className="mb-3 text-sm tabular-nums">
        {focused ? (
          <>
            <strong className="font-semibold">{focused.student_name}</strong> 마지막 수정{" "}
            {focused.updated_by_name} · {formatDateTime(focused.updated_at)}
          </>
        ) : (
          "칸을 누르면 마지막으로 고친 사람과 시각이 여기에 나옵니다."
        )}
      </p>
      <DataTable dense onKeyDown={onKeyDown} onPaste={onPaste}>
        <thead>
          <tr>
            <Th className="sticky left-0 z-10 bg-card">이름</Th>
            {extra && <Th>{extra.label}</Th>}
            {columns.map((column) => (
              <Th key={column.field} className="px-1 leading-tight whitespace-pre-line">
                {column.label.replace("·", "·\n").replace("(", "\n(")}
              </Th>
            ))}
            {action && (
              <Th>
                <span className="sr-only">응시</span>
              </Th>
            )}
          </tr>
        </thead>
        <tbody ref={body}>
          {cards.map((card, row) => (
            <tr
              key={card.id}
              onFocus={() => setFocusedId(card.id)}
              className={cn(!card.is_target && "bg-muted text-muted-foreground")}
            >
              <Td
                className={cn(
                  "sticky left-0 z-10 pr-3 font-medium",
                  card.is_target ? "bg-card" : "bg-muted",
                )}
              >
                {card.student_name}
                {card.student_status !== "enrolled" && (
                  <span className="block">
                    <StudentStatusLabel status={card.student_status} />
                  </span>
                )}
              </Td>
              {extra && <Td>{extra.render(card)}</Td>}
              {columns.map((column, col) => {
                const text = cells.text(card, column.field);
                const issue = cells.issue(card, column.field);
                const readOnly = column.readOnly || !card.is_target;
                const props = {
                  "aria-label": `${card.student_name} ${column.label}`,
                  "aria-invalid": issue ? true : undefined,
                  "data-row": row,
                  "data-col": col,
                  value: text,
                  className: cn(
                    CONTROL,
                    readOnly && "bg-muted",
                    !card.is_target && "text-muted-foreground disabled:text-muted-foreground",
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
                          className={cn(props.className, SELECT)}
                          disabled={readOnly}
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
                          readOnly={readOnly}
                          list={column.list}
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
              {action && <Td className="pr-0 pl-1 text-right">{action(card)}</Td>}
            </tr>
          ))}
          {cards.length === 0 && (
            <EmptyRow colSpan={columns.length + (extra ? 2 : 1) + (action ? 1 : 0)}>
              아직 학생이 없습니다. 학생관리에서 이 반에 학생을 배정하면 저절로 들어옵니다.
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
              {action && <Td className="border-border" />}
            </tr>
          </tfoot>
        )}
      </DataTable>
    </>
  );
}
