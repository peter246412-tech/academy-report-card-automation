import "server-only";
import { PREVIEW_TERMS } from "@/lib/preview";
import { isPreview } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { sortTerms, type Term } from "@/lib/terms";

export async function listTerms(): Promise<Term[]> {
  if (isPreview) return PREVIEW_TERMS;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("terms")
    .select("id, year, quarter, startDate:start_date, endDate:end_date, status")
    .overrideTypes<Term[], { merge: false }>();
  if (error) throw new Error(`분기 목록을 불러오지 못했습니다: ${error.message}`);
  return sortTerms(data);
}
