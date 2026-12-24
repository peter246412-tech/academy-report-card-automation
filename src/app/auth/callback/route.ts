import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// 가입 hook(hook_allow_only_staff)이 구글이 아닌 계정을 막을 때 돌려주는 문구.
const GOOGLE_ONLY = "google_only";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/", request.url));
  }

  const reason = params.get("error_description")?.includes(GOOGLE_ONLY)
    ? "google-only"
    : "failed";
  return NextResponse.redirect(new URL(`/login?error=${reason}`, request.url));
}
