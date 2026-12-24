import { todayInSeoul } from "./dates";

export type Term = {
  id: string;
  year: number;
  quarter: number;
  startDate: string;
  endDate: string;
  status: "open" | "locked";
};

export function sortTerms(terms: readonly Term[]): Term[] {
  return [...terms].sort((a, b) => b.year - a.year || b.quarter - a.quarter);
}

/**
 * 작성 중인 분기인지. 이 분기의 성적표는 학년과 반을 학생관리에서 그대로 가져온다.
 * 고치려고 잠금을 푼 지난 분기는 시험 당시 값을 지킨다. DB의 private.follows_students와 같다.
 */
export function followsStudents(terms: readonly Term[], term: Term): boolean {
  return term.status === "open" && sortTerms(terms)[0].id === term.id;
}

/**
 * 주소의 분기가 없거나 잘못되면 오늘이 속한 분기를 고른다. 아직 열지 않은 분기면 열려 있는
 * 최신 분기를, 그것도 없으면 가장 최근 분기를 고른다.
 */
export function resolveTerm(
  terms: readonly Term[],
  requestedId: string | null | undefined,
  today = todayInSeoul(),
): Term | null {
  const sorted = sortTerms(terms);
  const now = quarterOf(today);
  return (
    sorted.find((term) => term.id === requestedId) ??
    sorted.find((term) => term.year === now.year && term.quarter === now.quarter) ??
    sorted.find((term) => term.status === "open") ??
    sorted[0] ??
    null
  );
}

/** 새로 열 분기의 기본값. 가장 최근 분기의 다음 분기이고, 분기가 없으면 오늘이 속한 분기다. */
export function nextTerm(
  terms: readonly Term[],
  today: string,
): Pick<Term, "year" | "quarter" | "startDate" | "endDate"> {
  const latest = sortTerms(terms)[0];
  const { year, quarter } = !latest
    ? quarterOf(today)
    : latest.quarter === 1
      ? { year: latest.year, quarter: 2 }
      : { year: latest.year + 1, quarter: 1 };
  return { year, quarter, ...quarterDates(year, quarter) };
}

/** 분기는 반년이다. 1분기(1~6월)는 4월 중간·6월 기말, 2분기(7~12월)는 10월 중간·12월 기말을 치른다. */
export const QUARTERS = [1, 2] as const;

/** 날짜(YYYY-MM-DD)가 속한 분기. */
function quarterOf(date: string) {
  const [year, month] = date.split("-").map(Number);
  return { year, quarter: month <= 6 ? 1 : 2 };
}

export function quarterDates(year: number, quarter: number) {
  const [start, end] = quarter === 1 ? ["01-01", "06-30"] : ["07-01", "12-31"];
  return { startDate: `${year}-${start}`, endDate: `${year}-${end}` };
}

export function termLabel(term: Term): string {
  return `${term.year}년 ${term.quarter}분기`;
}

export function withTerm(path: string, termId: string | null | undefined): string {
  return termId ? `${path}?term=${encodeURIComponent(termId)}` : path;
}
