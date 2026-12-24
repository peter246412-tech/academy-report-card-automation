import { cn } from "@/lib/utils";
import { TermLink } from "./term-link";

/** 한 메뉴 안에서 화면을 나누는 탭. 주소가 바뀌는 링크다. */
export function Tabs({
  label,
  tabs,
}: {
  label: string;
  tabs: readonly { href: string; label: string; count?: number; current: boolean }[];
}) {
  return (
    <nav aria-label={label} className="-mt-2 mb-7 flex flex-wrap gap-x-6 border-b">
      {tabs.map((tab) => (
        <TermLink
          key={tab.href}
          plain
          href={tab.href}
          aria-current={tab.current ? "page" : undefined}
          className={cn(
            "-mb-px flex h-11 items-center gap-1.5 border-b-2 text-base",
            tab.current
              ? "border-gold font-semibold"
              : "border-transparent text-secondary-foreground hover:text-foreground",
          )}
        >
          {tab.label}
          {tab.count !== undefined && (
            <span className="text-sm font-normal text-secondary-foreground tabular-nums">
              {tab.count}
            </span>
          )}
        </TermLink>
      ))}
    </nav>
  );
}
