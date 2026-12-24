"use client";

import { useRef, useState } from "react";
import type { ActionResult } from "@/lib/action-result";
import { isPdf, ReadError, type Progress } from "@/lib/textbooks/read-file";
import { startUpload, type UploadedFile } from "./actions";

export type Reader<T> = ReturnType<typeof useReader<T>>;

/** 파일이나 사진에서 글자를 읽는 동안의 진행과 결과. */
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
      const known = reason instanceof ReadError;
      if (!known) console.error(reason);
      if (!current()) return;
      setError(
        known ? reason.message : "글자를 읽지 못했습니다. 새로고침한 뒤 파일을 다시 골라 주세요.",
      );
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

/** 원본 PDF를 비공개 보관함에 바로 올린다. PDF가 아니면 원본을 두지 않는다. */
export async function uploadOriginal(file: File | null): Promise<ActionResult<UploadedFile>> {
  if (!file || !isPdf(file)) return { ok: true, data: null };
  const started = await startUpload();
  if (!started.ok) return started;
  const { path, url } = started.data;
  const response = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/pdf" },
    body: file,
  }).catch(() => null);
  return response?.ok
    ? { ok: true, data: { path, name: file.name } }
    : {
        ok: false,
        message:
          "원본 파일을 올리지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요. 읽은 글자는 그대로 있습니다.",
      };
}
