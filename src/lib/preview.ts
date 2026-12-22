import type { Viewer } from "@/lib/auth/viewer";
import type { Term } from "@/lib/terms";

/** Supabase 연결 전 화면 확인용 가상 데이터. */
export const PREVIEW_VIEWER: Viewer = {
  kind: "staff",
  name: "미리보기",
  role: "admin",
};

export const PREVIEW_TERMS: Term[] = [
  {
    id: "preview-2026-4",
    year: 2026,
    quarter: 4,
    startDate: "2026-10-01",
    endDate: "2026-12-31",
    status: "open",
  },
  {
    id: "preview-2026-3",
    year: 2026,
    quarter: 3,
    startDate: "2026-07-01",
    endDate: "2026-09-30",
    status: "locked",
  },
];
