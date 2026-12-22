"use client";

import { Lock } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { findNavItem } from "@/lib/config/navigation";
import { resolveTerm, type Term } from "@/lib/terms";

export function LockedTermBanner({ terms }: { terms: Term[] }) {
  const termScoped = findNavItem(usePathname())?.termScoped;
  const term = resolveTerm(terms, useSearchParams().get("term"));
  if (!termScoped || term?.status !== "locked") return null;

  return (
    <p
      role="status"
      className="flex items-center gap-2 border-b border-notice-border bg-notice px-4 py-2 text-sm font-medium text-notice-foreground md:px-8"
    >
      <Lock aria-hidden className="size-4 shrink-0" />
      지난 분기 기록 · 읽기 전용
    </p>
  );
}
