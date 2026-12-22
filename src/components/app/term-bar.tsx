"use client";

import { Lock } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { isTermScoped } from "@/lib/config/navigation";
import { resolveTerm, type Term } from "@/lib/terms";
import { TermSelect } from "./term-select";

/** 분기 데이터를 다루는 화면 맨 위에 분기 선택과 오늘 날짜를 보여준다. */
export function TermBar({ terms, today }: { terms: Term[]; today: string }) {
  const pathname = usePathname();
  const term = resolveTerm(terms, useSearchParams().get("term"));
  if (!isTermScoped(pathname)) return null;

  return (
    <div className="mb-8 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TermSelect terms={terms} />
        <p className="text-sm text-muted-foreground">{today}</p>
      </div>
      {term?.status === "locked" && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg bg-notice px-3 py-2 text-sm font-medium text-notice-foreground"
        >
          <Lock aria-hidden className="size-4 shrink-0" />
          지난 분기 기록 · 읽기 전용
        </p>
      )}
    </div>
  );
}
