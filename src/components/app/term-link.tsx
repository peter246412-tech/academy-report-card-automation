"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** 고른 분기를 유지하면서 이동하는 링크. */
export function TermLink({
  href,
  className,
  plain = false,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string; plain?: boolean }) {
  const term = useSearchParams().get("term");
  const separator = href.includes("?") ? "&" : "?";
  return (
    <Link
      href={term ? `${href}${separator}term=${encodeURIComponent(term)}` : href}
      className={cn(
        !plain && "font-medium text-link underline-offset-4 hover:text-link-hover hover:underline",
        className,
      )}
      {...props}
    />
  );
}
