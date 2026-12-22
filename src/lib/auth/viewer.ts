import "server-only";
import { cache } from "react";
import { PREVIEW_VIEWER } from "@/lib/preview";
import { isPreview } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export type StaffRole = "admin" | "teacher";

export type Viewer =
  | { kind: "anonymous" }
  | { kind: "unapproved"; email: string | null }
  | { kind: "staff"; name: string; role: StaffRole };

/** 현재 요청을 보낸 사람이 승인된 직원인지 확인한다. */
export const getViewer = cache(async (): Promise<Viewer> => {
  if (isPreview) return PREVIEW_VIEWER;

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
    return { kind: "unapproved", email: auth.claims.email ?? null };
  }
  return { kind: "staff", name: profile.name, role: profile.role };
});
