"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { findNavItem, NAV_GROUPS } from "@/lib/config/navigation";
import { withTerm } from "@/lib/terms";
import { cn } from "@/lib/utils";

export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const current = findNavItem(usePathname());
  const termId = useSearchParams().get("term");

  return (
    <nav aria-label="주 메뉴" className="flex flex-col gap-3 px-3">
      {NAV_GROUPS.map((group) => (
        <ul
          key={group[0].href}
          className="flex flex-col gap-0.5 border-sidebar-border not-first:border-t not-first:pt-3"
        >
          {group.map((item) => {
            const active = item === current;
            return (
              <li key={item.href}>
                <Link
                  href={withTerm(item.href, termId)}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                  className={cn(
                    "flex h-11 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors md:h-9",
                    active
                      ? "bg-accent font-semibold text-accent-foreground"
                      : "text-foreground hover:bg-secondary",
                  )}
                >
                  <item.icon aria-hidden className="size-4 shrink-0" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      ))}
    </nav>
  );
}
