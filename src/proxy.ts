import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv, isPreview } from "@/lib/supabase/env";

/** 세션을 갱신하고, 로그인하지 않은 요청을 로그인 화면으로 보낸다. 직원 승인 여부는 화면과 DB(RLS)에서 확인한다. */
export async function proxy(request: NextRequest) {
  if (isPreview) return NextResponse.next();

  let response = NextResponse.next({ request });
  const { url, publishableKey } = getSupabaseEnv();

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  // createServerClient와 getClaims 사이에 다른 코드를 넣지 않는다. 세션이 임의로 끊길 수 있다.
  const { data } = await supabase.auth.getClaims();

  const { pathname } = request.nextUrl;
  const isPublic = pathname === "/login" || pathname.startsWith("/auth/");
  if (!data?.claims && !isPublic) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return response;
}

// vendor는 공개된 라이브러리 파일이고, preview-files는 운영 빌드에서 항상 404다.
// proxy를 거치면 요청 본문이 10MB에서 잘려 미리보기에 큰 PDF를 올릴 수 없다.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.jpg|vendor/|preview-files/).*)"],
};
