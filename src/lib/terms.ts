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

export function termLabel(term: Term): string {
  return `${term.year}년 ${term.quarter}분기`;
}

export function withTerm(path: string, termId: string | null | undefined): string {
  return termId ? `${path}?term=${encodeURIComponent(termId)}` : path;
}
