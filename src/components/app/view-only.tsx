import { permittedRoles, type Permission } from "@/lib/config/staff";

/** 고칠 권한이 없는 화면에서 버튼이 없는 이유를 알려준다. */
export function ViewOnly({
  permission,
  what,
  lead = "보기만 할 수 있는 화면입니다.",
}: {
  permission: Permission;
  /** "학생 정보는"처럼 조사까지 적는다. */
  what: string;
  lead?: string;
}) {
  return (
    <p className="mb-5 rounded-lg border bg-card px-4 py-3 text-sm">
      {lead} {what} {permittedRoles(permission)} 계정이 고칠 수 있습니다.
    </p>
  );
}
