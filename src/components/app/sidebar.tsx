import { signOut } from "@/lib/auth/actions";
import type { StaffRole } from "@/lib/auth/viewer";
import { STAFF_ROLE_LABELS } from "@/lib/config/staff";
import { HomeLink, NavList, SettingsLink } from "./nav-list";

/** 휴대폰에서는 화면 위에 쌓인다. */
export function Sidebar({ name, role }: { name: string; role: StaffRole }) {
  return (
    <header className="flex flex-col bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:overflow-y-auto">
      <div className="px-4 pt-4 pb-3 md:px-6 md:pt-8 md:pb-8">
        <HomeLink />
      </div>
      <NavList />
      <div className="flex items-center gap-1 border-t border-sidebar-border px-4 py-1 text-sm md:mt-auto md:block md:px-6 md:py-5">
        <p className="mr-auto min-w-0 truncate">
          {name} <span className="text-sidebar-muted">{STAFF_ROLE_LABELS[role]}</span>
        </p>
        <div className="flex items-center gap-4 text-xs text-sidebar-muted md:mt-2">
          <SettingsLink />
          <form action={signOut}>
            <button
              type="submit"
              className="h-11 rounded-sm underline-offset-4 hover:text-sidebar-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold md:h-6"
            >
              로그아웃
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
