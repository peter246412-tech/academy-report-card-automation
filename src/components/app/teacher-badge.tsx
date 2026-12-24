import { nameWithTitle, type StaffRole } from "@/lib/config/staff";

/** 반의 담당 이름. 담당이 없으면 흐리게 "담당 미정"이라고 적는다. */
export function TeacherBadge({ name, role }: { name: string | null; role: StaffRole | null }) {
  if (!name || !role) return <span className="text-sm text-muted-foreground">담당 미정</span>;
  return (
    <span className="rounded-full border border-notice-border bg-notice px-3 py-0.5 text-sm font-medium text-notice-foreground">
      {nameWithTitle(name, role)}
    </span>
  );
}
