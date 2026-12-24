import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { can, permittedRoles, type Permission, type StaffRole } from "@/lib/config/staff";
import { getPreviewUser } from "@/lib/preview-user";
import { isPreview } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export type Viewer =
  | { kind: "anonymous" }
  /** waiting은 원장의 승인을 기다리는 중인지. 거절되었거나 삭제된 계정이면 false. */
  | { kind: "unapproved"; email: string | null; waiting: boolean }
  | { kind: "staff"; name: string; role: StaffRole };

/** 현재 요청을 보낸 사람이 승인된 직원인지 확인한다. */
export const getViewer = cache(async (): Promise<Viewer> => {
  if (isPreview) {
    const { role, name } = await getPreviewUser();
    return role === "waiting"
      ? { kind: "unapproved", email: "waiting-preview@example.com", waiting: true }
      : { kind: "staff", name, role };
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { kind: "anonymous" };

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("name, role, is_active")
    .eq("id", auth.claims.sub)
    .maybeSingle<{ name: string; role: StaffRole; is_active: boolean }>();
  if (error) throw new Error(`직원 정보를 불러오지 못했습니다: ${error.message}`);

  if (!profile?.is_active) {
    const { data: request } = await supabase
      .from("staff_requests")
      .select("id")
      .eq("id", auth.claims.sub)
      .maybeSingle();
    return {
      kind: "unapproved",
      email: auth.claims.email ?? null,
      waiting: request !== null,
    };
  }
  return { kind: "staff", name: profile.name, role: profile.role };
});

/** 화면에서 쓰는 역할. 승인되지 않은 사람은 들어올 수 없다. */
export async function getRole(): Promise<StaffRole> {
  const viewer = await getViewer();
  if (viewer.kind !== "staff") redirect(viewer.kind === "anonymous" ? "/login" : "/not-approved");
  return viewer.role;
}

/** message를 그대로 화면에 보여준다. */
export class PermissionError extends Error {}

/** 저장 작업 전에 역할을 확인한다. DB에서도 막지만 이유를 알기 쉽게 알려준다. */
export async function requirePermission(permission: Permission): Promise<void> {
  const viewer = await getViewer();
  if (viewer.kind !== "staff" || !can(viewer.role, permission)) {
    throw new PermissionError(
      `이 일은 ${permittedRoles(permission)} 계정만 할 수 있습니다. 필요하면 원장님께 역할 변경을 요청해 주세요.`,
    );
  }
}
