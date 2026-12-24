import { STAFF_ROLE_LABELS, type StaffRole } from "@/lib/config/staff";
import { cn } from "@/lib/utils";
import { HomeLink, NavList, SettingsLink } from "./nav-list";
import { TermLink } from "./term-link";

/** 휴대폰에서는 화면 위에 쌓인다. */
export function Sidebar({
  name,
  role,
  waiting,
}: {
  name: string;
  role: StaffRole;
  /** 원장에게만 보여주는 승인 대기 인원. */
  waiting: number;
}) {
  return (
    <header className="flex flex-col print:hidden bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:h-dvh md:w-62 md:shrink-0 md:overflow-y-auto">
      <div className="px-4 pt-4 pb-3 md:px-7 md:pt-5 md:pb-8">
        <HomeLink />
      </div>
      <NavList />
      {waiting > 0 && (
        <TermLink
          plain
          href="/settings?tab=accounts"
          className="mx-4 mt-2 inline-flex h-11 items-center justify-center rounded-lg border border-gold px-3 text-sm font-medium text-gold hover:bg-sidebar-accent focus-visible:outline-gold md:mx-4.5 md:mt-auto md:h-10"
        >
          승인 대기 {waiting}
        </TermLink>
      )}
      <div
        className={cn(
          "mx-4 mt-2 flex items-center gap-2.5 border-t border-sidebar-border py-1.5 md:mx-4.5 md:px-3 md:pt-4.5 md:pb-7",
          waiting > 0 ? "md:mt-4" : "md:mt-auto",
        )}
      >
        <span
          aria-hidden
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-border text-sm text-gold"
        >
          {name.slice(0, 1)}
        </span>
        <p className="mr-auto min-w-0 text-sm leading-tight font-medium">
          <span className="block truncate">{name}</span>
          <span className="block text-xs font-normal text-sidebar-muted">
            {STAFF_ROLE_LABELS[role]} · 영어과
          </span>
        </p>
        <SettingsLink />
      </div>
    </header>
  );
}
