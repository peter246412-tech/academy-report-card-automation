"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/action-result";

/** 저장 중 표시와 결과 문구를 함께 다룬다. 실패해도 입력한 내용은 그대로 남는다. */
export function useSave() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function save<T>(
    work: () => Promise<ActionResult<T>>,
    onSuccess?: (data: T) => string | void,
  ) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        const result = await work();
        startTransition(() => {
          if (result.ok) setNotice(onSuccess?.(result.data) ?? null);
          else setError(result.message);
        });
      } catch {
        startTransition(() =>
          setError("서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요."),
        );
      }
    });
  }

  return { pending, error, notice, save };
}

export function SaveMessage({ error, notice }: { error: string | null; notice?: string | null }) {
  return (
    <>
      {error && (
        <p
          role="alert"
          className="rounded-md bg-notice px-2.5 py-1.5 text-sm text-notice-foreground"
        >
          {error}
        </p>
      )}
      <p
        role="status"
        className="w-fit rounded-md bg-success px-2.5 py-1.5 text-sm text-success-foreground empty:hidden"
      >
        {notice}
      </p>
    </>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
    </div>
  );
}

export function formValues(form: HTMLFormElement): (name: string) => string {
  const data = new FormData(form);
  return (name) => String(data.get(name) ?? "");
}
