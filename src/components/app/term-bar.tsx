"use client";

import { Lock } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { isTermScoped } from "@/lib/config/navigation";
import { resolveTerm, type Term } from "@/lib/terms";
import { TermMenu } from "./term-menu";
import { TermSelect } from "./term-select";

/** 분기 데이터를 다루는 화면 맨 위에 분기 선택과 오늘 날짜를 보여준다. 분기 관리 메뉴는 홈에서 원장에게만 보인다. */
export function TermBar({
  terms,
  today,
  todayLabel,
  canManage,
}: {
  terms: Term[];
  today: string;
  todayLabel: string;
  canManage: boolean;
}) {
  const pathname = usePathname();
  const term = resolveTerm(terms, useSearchParams().get("term"));
  if (!isTermScoped(pathname)) return null;

  return (
    <div className="mb-8 flex flex-col gap-3 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <TermSelect terms={terms} />
          {canManage && pathname === "/" && <TermMenu terms={terms} term={term} today={today} />}
        </div>
        <p className="text-sm text-secondary-foreground">{todayLabel}</p>
      </div>
      {term?.status === "locked" && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg bg-notice px-3 py-2 text-sm font-medium text-notice-foreground"
        >
          <Lock aria-hidden className="size-4 shrink-0" />
          지난 분기 기록입니다. 보기만 할 수 있습니다.
        </p>
      )}
    </div>
  );
}
