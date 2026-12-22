"use client";

import { usePathname } from "next/navigation";
import { isUnder, MENU } from "@/lib/config/navigation";
import { cn } from "@/lib/utils";
import { Brand } from "./brand";
import { TermLink } from "./term-link";

const FOCUS = "rounded-sm focus-visible:outline-gold";

export function HomeLink() {
  const active = usePathname() === "/";
  return (
    <TermLink
      plain
      href="/"
      aria-label="월드프렙학원 홈"
      aria-current={active ? "page" : undefined}
      className={cn("inline-block", FOCUS)}
    >
      <Brand />
    </TermLink>
  );
}

export function NavList() {
  const pathname = usePathname();
  return (
    <nav aria-label="주 메뉴">
      <ul className="flex md:flex-col md:gap-1">
        {MENU.map((item) => {
          const active = isUnder(pathname, item.href);
          return (
            <li key={item.href} className="flex-1">
              <TermLink
                plain
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-11 items-center justify-center border-gold px-2 text-sm whitespace-nowrap transition-colors focus-visible:-outline-offset-2 focus-visible:outline-gold max-md:border-b-3 md:justify-start md:border-l-3 md:px-5.25",
                  active
                    ? "bg-sidebar-accent font-semibold text-sidebar-foreground"
                    : "border-transparent text-sidebar-muted hover:text-sidebar-foreground",
                )}
              >
                {item.label}
              </TermLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function SettingsLink() {
  const active = isUnder(usePathname(), "/settings");
  return (
    <TermLink
      plain
      href="/settings"
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex h-11 items-center underline-offset-4 hover:text-sidebar-foreground hover:underline md:h-6",
        active && "font-semibold text-sidebar-foreground",
        FOCUS,
      )}
    >
      설정
    </TermLink>
  );
}
