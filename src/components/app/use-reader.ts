"use client";

import { useRef, useState } from "react";
import { ReadError } from "@/lib/pdf/open";
import type { Progress } from "@/lib/textbooks/read-file";

/** 읽다가 멈춘 까닭을 화면에 보일 말로 바꾼다. */
export function readFailure(reason: unknown): string {
  if (reason instanceof ReadError) return reason.message;
  console.error(reason);
  return "파일을 읽지 못했습니다. 새로고침한 뒤 파일을 다시 골라 주세요.";
}

export type Reader<T> = ReturnType<typeof useReader<T>>;

/** 고른 파일이나 사진을 읽는 동안의 진행과 결과. */
export function useReader<T>() {
  const [result, setResult] = useState<T | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 읽는 중에 다른 파일을 고르면 먼저 고른 파일의 결과는 버린다.
  const turn = useRef(0);

  async function read(work: (onProgress: Progress) => Promise<T>, onRead?: (value: T) => void) {
    const mine = (turn.current += 1);
    const current = () => mine === turn.current;
    setResult(null);
    setError(null);
    setProgress("파일을 여는 중입니다");
    try {
      const value = await work((done, total) => {
        if (current()) setProgress(`글자를 읽는 중입니다 (${done} / ${total})`);
      });
      if (!current()) return;
      setResult(value);
      onRead?.(value);
    } catch (reason) {
      const message = readFailure(reason);
      if (!current()) return;
      setError(message);
    }
    setProgress(null);
  }

  function reset() {
    turn.current += 1;
    setResult(null);
    setError(null);
    setProgress(null);
  }

  return { result, progress, error, read, reset };
}
