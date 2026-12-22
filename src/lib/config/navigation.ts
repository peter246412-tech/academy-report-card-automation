export const MENU = [
  { href: "/students", label: "학생관리" },
  { href: "/classes", label: "반 · 선생님 관리" },
  { href: "/textbooks", label: "교재관리" },
] as const;

export const HOME_SHORTCUTS = [
  { href: "/students", label: "학생관리", description: "등록, 반 이동, 휴원·퇴원" },
  { href: "/report-cards", label: "성적표 작성", description: "점수·코멘트 입력과 인쇄" },
  { href: "/lesson-plans", label: "학습계획표", description: "반별 분기 수업 계획" },
  { href: "/exam-papers", label: "시험지 만들기", description: "교재 범위로 문제 만들기" },
] as const;

/** 선택한 분기의 데이터를 다루는 화면. 분기 드롭다운과 잠긴 분기 안내를 표시한다. */
const TERM_SCOPED = ["/", "/report-cards", "/lesson-plans", "/exam-papers"];

export function isUnder(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}

export function isTermScoped(pathname: string): boolean {
  return TERM_SCOPED.some((href) => isUnder(pathname, href));
}
