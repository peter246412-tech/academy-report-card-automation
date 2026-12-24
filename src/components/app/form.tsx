"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/utils";

/** 저장 중 표시와 결과 문구를 함께 다룬다. 실패해도 입력한 내용은 그대로 남는다. */
export function useSave() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  function save<T>(work: () => Promise<ActionResult<T>>, onSuccess?: (data: T) => string | void) {
    setError(null);
    setNotice(null);
    setDirty(false);
    const fail = (message: string) =>
      startTransition(() => {
        setError(message);
        setDirty(true);
      });
    startTransition(async () => {
      try {
        const result = await work();
        if (result.ok) {
          startTransition(() => {
            setNotice(onSuccess?.(result.data) ?? null);
            // 저장하면 입력칸을 저장된 값으로 새로 만드는 화면이 많다.
            setDirty(false);
          });
        } else fail(result.message);
      } catch {
        fail("서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 저장해 주세요.");
      }
    });
  }

  /** form의 onInput에 넣으면 저장하지 않은 내용이 있는지 알 수 있다. */
  const touch = () => setDirty(true);
  return { pending, error, notice, dirty, touch, save };
}

/**
 * 저장 상태와 저장 버튼. 모든 화면에서 구역 제목 줄의 오른쪽 끝에 둔다.
 * 고친 내용이 있을 때만 버튼이 진해진다.
 */
export function SaveButton({
  form,
  pending,
  error,
  dirty,
}: {
  /** 저장할 form의 id. */
  form: string;
  pending: boolean;
  error: string | null;
  dirty: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <SaveState pending={pending} failed={error !== null} dirty={dirty} />
      <Button type="submit" form={form} variant={dirty ? "default" : "outline"} disabled={pending}>
        {pending ? "저장 중" : error ? "다시 저장" : "저장하기"}
      </Button>
    </div>
  );
}

export function SaveState({
  pending,
  failed,
  dirty,
}: {
  pending: boolean;
  failed: boolean;
  dirty: boolean;
}) {
  return (
    <p
      role="status"
      className={cn(
        "rounded-md px-2.5 py-1.5 text-sm font-medium",
        !pending && (failed || dirty)
          ? "bg-notice text-notice-foreground"
          : "bg-success text-success-foreground",
      )}
    >
      {pending
        ? "저장 중"
        : failed
          ? "저장 실패"
          : dirty
            ? "아직 저장하지 않았습니다"
            : "모두 저장됨"}
    </p>
  );
}

export function SaveMessage({ error, notice }: { error: string | null; notice?: string | null }) {
  return (
    <>
      {error && (
        <p
          role="alert"
          className="rounded-md bg-notice px-3 py-2 text-sm font-medium text-notice-foreground"
        >
          {error}
        </p>
      )}
      <p
        role="status"
        className="w-fit rounded-md bg-success px-3 py-2 text-sm font-medium text-success-foreground empty:hidden"
      >
        {notice}
      </p>
    </>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function formValues(form: HTMLFormElement): (name: string) => string {
  const data = new FormData(form);
  return (name) => String(data.get(name) ?? "");
}
