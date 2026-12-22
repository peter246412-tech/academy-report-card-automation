import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// 가입 차단 hook(hook_allow_only_staff)이 돌려주는 문구.
const NOT_APPROVED = "staff_not_approved";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/", request.url));
  }

  const reason = params.get("error_description")?.includes(NOT_APPROVED)
    ? "not-approved"
    : "failed";
  return NextResponse.redirect(new URL(`/login?error=${reason}`, request.url));
}
