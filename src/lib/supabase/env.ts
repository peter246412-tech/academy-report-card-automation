const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/**
 * Supabase를 연결하기 전 개발 서버에서만 켜지는 화면 미리보기.
 * 운영 빌드에서는 켜지지 않으며, 연결 정보가 없으면 오류로 멈춘다.
 */
export const isPreview =
  process.env.NODE_ENV === "development" && !url && !publishableKey;

export function getSupabaseEnv(): { url: string; publishableKey: string } {
  if (!url || !publishableKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL과 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY를 .env.local에 설정해야 합니다.",
    );
  }
  // 대시보드의 Data API 화면은 주소 뒤에 /rest/v1/을 붙여 보여준다.
  return { url: new URL(url).origin, publishableKey };
}
