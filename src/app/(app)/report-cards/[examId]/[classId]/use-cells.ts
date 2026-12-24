"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { Subject } from "@/lib/config/report";
import { cellValue, parseScore, type CellField, type ReportCardRow } from "@/lib/report-cards";
import { saveCells, type CellChange } from "../../actions";

const SAVE_DELAY_MS = 800;

/** base는 고치기 시작할 때 저장되어 있던 값이다. 지금 저장된 값과 다르면 그 사이 다른 사람이 바꾼 것이다. */
type Draft = { cardId: string; field: CellField; text: string; base: string };
export type CellIssue = Draft & { kind: "invalid" | "conflict"; current: string };

const keyOf = (cardId: string, field: CellField) => `${cardId}|${field}`;

function polishedFrom(card: ReportCardRow, field: CellField): string | null | undefined {
  const [kind, subject] = field.split(".");
  return kind === "comment" ? card.originals[subject as Subject] : undefined;
}

/** 저장할 수 없는 값이면 undefined. */
function normalize(field: CellField, text: string): string | undefined {
  if (field.startsWith("score.")) {
    const score = parseScore(text);
    return score === undefined ? undefined : (score ?? "");
  }
  return text.trim() ? text : "";
}

/**
 * 표의 칸을 입력하는 대로 저장한다. 저장한 뒤 서버가 새 cards를 내려보내므로,
 * 저장된 값과 같아진 입력은 지우고 어긋난 입력만 남긴다.
 */
export function useCells(cards: ReportCardRow[]) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const { changes, issues, settled } = useMemo(() => {
    const byId = new Map(cards.map((card) => [card.id, card]));
    const changes: CellChange[] = [];
    const issues: CellIssue[] = [];
    const settled: string[] = [];
    for (const [key, draft] of Object.entries(drafts)) {
      const card = byId.get(draft.cardId);
      const current = card && cellValue(card, draft.field);
      const value = normalize(draft.field, draft.text);
      if (!card || current === undefined || value === current) settled.push(key);
      else if (value === undefined) issues.push({ ...draft, kind: "invalid", current });
      // 내 입력이 저장된 뒤 AI가 그 내용을 다듬은 것이면 어긋난 것이 아니다.
      else if (draft.base !== current && polishedFrom(card, draft.field) === value) {
        settled.push(key);
      } else if (draft.base !== current) issues.push({ ...draft, kind: "conflict", current });
      else changes.push({ cardId: draft.cardId, field: draft.field, value, expected: current });
    }
    return { changes, issues, settled };
  }, [cards, drafts]);

  const [seenCards, setSeenCards] = useState(cards);
  if (seenCards !== cards) {
    setSeenCards(cards);
    if (settled.length > 0) {
      setDrafts(Object.fromEntries(Object.entries(drafts).filter(([key]) => !settled.includes(key))));
    }
  }

  async function persist(batch: CellChange[]): Promise<boolean> {
    try {
      const result = await saveCells(batch);
      if (!result.ok) setFailure(result.message);
      return result.ok;
    } catch {
      setFailure("서버에 연결하지 못했습니다. 입력한 내용은 화면에 남아 있습니다.");
      return false;
    }
  }

  useEffect(() => {
    if (saving || failure || changes.length === 0) return;
    const timer = setTimeout(() => startSaving(() => persist(changes).then(() => {})), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [changes, failure, saving]);

  // 저장하기 전에 다른 화면으로 가도 입력한 내용을 잃지 않는다.
  const unsaved = useRef<CellChange[]>([]);
  useEffect(() => {
    unsaved.current = saving ? [] : changes;
  }, [changes, saving]);
  useEffect(
    () => () => {
      if (unsaved.current.length > 0) void saveCells(unsaved.current);
    },
    [],
  );
  const busy = saving || changes.length > 0;
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  function setCells(cells: { card: ReportCardRow; field: CellField; text: string }[]) {
    setFailure(null);
    setDrafts((previous) => {
      const next = { ...previous };
      for (const { card, field, text } of cells) {
        const key = keyOf(card.id, field);
        // 원래 값으로 되돌려 적으면 고치지 않은 것이다.
        if (text === cellValue(card, field)) {
          delete next[key];
          continue;
        }
        next[key] = {
          cardId: card.id,
          field,
          text,
          base: previous[key]?.base ?? cellValue(card, field),
        };
      }
      return next;
    });
  }

  return {
    saving,
    busy,
    failure,
    issues,
    text: (card: ReportCardRow, field: CellField) =>
      drafts[keyOf(card.id, field)]?.text ?? cellValue(card, field),
    issue: (card: ReportCardRow, field: CellField) =>
      issues.find((item) => item.cardId === card.id && item.field === field),
    setCells,
    retry: () => setFailure(null),
    /** 어긋난 칸에서 다른 사람이 저장한 값을 받아들인다. */
    acceptTheirs: ({ cardId, field }: CellIssue) =>
      setDrafts((previous) => {
        const next = { ...previous };
        delete next[keyOf(cardId, field)];
        return next;
      }),
    /** 어긋난 칸에서 내가 입력한 값을 저장한다. */
    keepMine: ({ cardId, field, text, current }: CellIssue) =>
      setDrafts((previous) => ({
        ...previous,
        [keyOf(cardId, field)]: { cardId, field, text, base: current },
      })),
    /** 남은 입력을 저장한 뒤 이어서 할 일을 한다. */
    saveThen: (next: () => void) =>
      startSaving(async () => {
        if (changes.length === 0 || (await persist(changes))) next();
      }),
  };
}
export type Cells = ReturnType<typeof useCells>;
