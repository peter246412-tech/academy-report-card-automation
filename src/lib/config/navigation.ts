export const MENU = [
  { href: "/students", label: "학생관리" },
  { href: "/classes", label: "반 · 선생님 관리" },
  { href: "/textbooks", label: "교재관리" },
] as const;

export const HOME_SHORTCUTS = [
  { href: "/students", label: "학생관리", description: "등록 · 반 이동 · 퇴원" },
  { href: "/report-cards", label: "성적표 작성", description: "점수 입력 · 시상 · 출력" },
  { href: "/lesson-plans", label: "학습계획표", description: "분기별 반 계획" },
  { href: "/exam-papers", label: "시험지 만들기", description: "학생별 출제 · 교재별 보관함" },
] as const;

/**
 * 선택한 분기의 데이터를 다루는 화면. 분기 드롭다운과 잠긴 분기 안내를 표시한다.
 * 시험지 보관함은 교재별로 모아 해마다 다시 쓰므로 넣지 않는다.
 */
const TERM_SCOPED = ["/", "/report-cards", "/lesson-plans", "/exam-papers/writing"];

export function isUnder(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}

export function isTermScoped(pathname: string): boolean {
  return TERM_SCOPED.some((href) => isUnder(pathname, href));
}
