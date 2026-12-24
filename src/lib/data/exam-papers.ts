import "server-only";
import { getDb } from "@/lib/db";
import { comparePapers, type NameFields, type PaperRange } from "@/lib/textbooks/papers";
import { isUuid } from "./school";

/** 시험지 보관함의 공식 시험지. */
export type ExamPaperRow = PaperRange & {
  id: string;
  textbook_id: string;
  name: string | null;
  name_fields: NameFields;
  /** 원본을 조금 줄여 머리글 자리를 만든다. */
  shrink: boolean;
  file_path: string;
  file_name: string;
  created_at: string;
  updated_at: string;
};

export async function listExamPapers(textbookId: string): Promise<ExamPaperRow[]> {
  const rows = await (await getDb()).list<ExamPaperRow>("exam_papers", { textbook_id: textbookId });
  return rows.sort(comparePapers);
}

export async function getExamPaper(id: string): Promise<ExamPaperRow | undefined> {
  if (!isUuid(id)) return undefined;
  return (await (await getDb()).list<ExamPaperRow>("exam_papers", { id }))[0];
}
