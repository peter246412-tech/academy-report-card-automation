import type { StaffRole } from "@/lib/auth/viewer";
import type { Term } from "@/lib/terms";
import { MobileNav } from "./mobile-nav";
import { TermSelect } from "./term-select";
import { UserMenu } from "./user-menu";

export function TopBar({ terms, name, role }: { terms: Term[]; name: string; role: StaffRole }) {
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-2 md:px-8">
      <MobileNav />
      <TermSelect terms={terms} />
      <div className="ml-auto">
        <UserMenu name={name} role={role} />
      </div>
    </header>
  );
}
