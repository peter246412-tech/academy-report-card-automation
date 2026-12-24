import "server-only";
import { cookies } from "next/headers";
import type { StaffRole } from "@/lib/config/staff";

// 연결 전 미리보기에서 역할별 화면을 확인할 때 쓴다. preview_role 쿠키가 없으면 원장이다.
// id는 supabase/preview/seed.sql과 같다.
const USERS: Record<StaffRole | "waiting", { id: string; name: string }> = {
  admin: { id: "00000000-0000-4000-8000-000000000000", name: "미리보기" },
  teacher: { id: "00000000-0000-4000-8000-0000000000a1", name: "가상선생" },
  desk: { id: "00000000-0000-4000-8000-0000000000a2", name: "가상데스크" },
  assistant: { id: "00000000-0000-4000-8000-0000000000a3", name: "가상조교" },
  waiting: { id: "00000000-0000-4000-8000-0000000000a4", name: "가상대기" },
};

export async function getPreviewUser() {
  const chosen = (await cookies()).get("preview_role")?.value ?? "";
  const role = Object.hasOwn(USERS, chosen) ? (chosen as keyof typeof USERS) : "admin";
  return { role, ...USERS[role] };
}
