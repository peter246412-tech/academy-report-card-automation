"use client";

import { createContext, useContext, useState, useTransition } from "react";
import type { ActionResult } from "@/lib/action-result";

const OFFLINE = "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 저장해 주세요.";

/** 칸마다 저절로 저장하면서 화면 전체의 저장 상태를 함께 센다. */
export function useAutosave() {
  const [, startTransition] = useTransition();
  const [running, setRunning] = useState(0);
  /** 저장하지 못한 칸과 다시 저장하는 방법. */
  const [failed, setFailed] = useState<ReadonlyMap<string, () => void>>(new Map());

  const setFailure = (key: string, retry: (() => void) | null) =>
    setFailed((before) => {
      if (!retry && !before.has(key)) return before;
      const next = new Map(before);
      if (retry) next.set(key, retry);
      else next.delete(key);
      return next;
    });

  function run<T>(
    key: string,
    work: () => Promise<ActionResult<T>>,
    retry?: () => void,
  ): Promise<ActionResult<T>> {
    setRunning((count) => count + 1);
    return new Promise((resolve) =>
      startTransition(async () => {
        let result: ActionResult<T>;
        try {
          result = await work();
        } catch {
          result = { ok: false, message: OFFLINE };
        }
        setRunning((count) => count - 1);
        setFailure(key, result.ok ? null : (retry ?? null));
        resolve(result);
      }),
    );
  }

  return {
    busy: running > 0,
    failures: failed.size,
    run,
    forget: (key: string) => setFailure(key, null),
    retryAll: () => [...failed.values()].forEach((retry) => retry()),
  };
}
export type Autosave = ReturnType<typeof useAutosave>;

export const AutosaveContext = createContext<Autosave | null>(null);

/** 칸 하나의 값. 저장에 실패해도 입력한 값은 남는다. */
export function useCell(
  key: string,
  value: string,
  save: (next: string, expected: string) => Promise<ActionResult>,
) {
  const autosave = useContext(AutosaveContext)!;
  const [text, setText] = useState(value);
  const [saved, setSaved] = useState(value);
  const [seen, setSeen] = useState(value);
  const [error, setError] = useState<string | null>(null);

  // 다른 칸을 저장하면서 이 값도 바뀌었으면 따라간다. 적고 있던 글은 지우지 않는다.
  if (seen !== value) {
    setSeen(value);
    setSaved(value);
    if (text === saved) setText(value);
  }

  async function commit(next: string) {
    setText(next);
    if (next === saved) {
      setError(null);
      autosave.forget(key);
      return;
    }
    const result = await autosave.run(
      key,
      () => save(next, saved),
      () => void commit(next),
    );
    setError(result.ok ? null : result.message);
    if (result.ok) setSaved(next);
  }
  return { text, setText, error, commit };
}
