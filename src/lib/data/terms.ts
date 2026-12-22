import "server-only";
import { getDb } from "@/lib/db";
import { sortTerms, type Term } from "@/lib/terms";

type TermRow = {
  id: string;
  year: number;
  quarter: number;
  start_date: string;
  end_date: string;
  status: Term["status"];
};

export async function listTerms(): Promise<Term[]> {
  const rows = await (await getDb()).list<TermRow>("terms");
  return sortTerms(
    rows.map((row) => ({
      id: row.id,
      year: row.year,
      quarter: row.quarter,
      startDate: row.start_date,
      endDate: row.end_date,
      status: row.status,
    })),
  );
}
