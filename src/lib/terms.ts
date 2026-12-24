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

/** 주소의 분기가 없거나 잘못되면 열려 있는 최신 분기를, 그것도 없으면 가장 최근 분기를 고른다. */
export function resolveTerm(
  terms: readonly Term[],
  requestedId: string | null | undefined,
): Term | null {
  const sorted = sortTerms(terms);
  return (
    sorted.find((term) => term.id === requestedId) ??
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
  const [todayYear, todayMonth] = today.split("-").map(Number);
  const quarter = latest ? (latest.quarter % 2) + 1 : todayMonth <= 6 ? 1 : 2;
  const year = latest ? latest.year + (latest.quarter === 2 ? 1 : 0) : todayYear;
  return { year, quarter, ...quarterDates(year, quarter) };
}

/** 분기는 1년에 2개다. 1분기는 4월 중간·6월 기말, 2분기는 10월 중간·12월 기말을 치른다. */
export const QUARTERS = [1, 2] as const;

export function quarterDates(year: number, quarter: number) {
  const [start, end] = quarter === 1 ? ["04-01", "06-30"] : ["10-01", "12-31"];
  return { startDate: `${year}-${start}`, endDate: `${year}-${end}` };
}

export function termLabel(term: Term): string {
  return `${term.year}년 ${term.quarter}분기`;
}

export function withTerm(path: string, termId: string | null | undefined): string {
  return termId ? `${path}?term=${encodeURIComponent(termId)}` : path;
}
