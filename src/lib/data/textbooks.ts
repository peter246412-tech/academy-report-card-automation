import "server-only";
import { getDb } from "@/lib/db";
import { BOOK_FIELD_AREAS, type Area, type BookNames } from "@/lib/textbooks/areas";
import { isUuid } from "./school";

export type TextbookRow = {
  id: string;
  area: Area;
  name: string;
  template_id: string | null;
  template_name: string | null;
  /** 올린 원본 PDF의 이름. */
  file_name: string | null;
  page_count: number;
  /** 시험지 보관함에 저장된 시험지 수. */
  paper_count: number;
  updated_at: string;
};

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, "ko", { numeric: true });

export async function listTextbooks(): Promise<TextbookRow[]> {
  return (await (await getDb()).list<TextbookRow>("textbook_list")).sort(byName);
}

export async function getTextbook(id: string): Promise<TextbookRow | undefined> {
  if (!isUuid(id)) return undefined;
  return (await (await getDb()).list<TextbookRow>("textbook_list", { id }))[0];
}

/** 보관함 안의 원본 경로. */
export async function getTextbookFile(id: string): Promise<string | null> {
  if (!isUuid(id)) return null;
  const [book] = await (
    await getDb()
  ).list<{ file_path: string | null }>("textbooks", {
    id,
  });
  return book?.file_path ?? null;
}

export type TextbookPageRow = {
  id: string;
  page_no: number;
  unit_no: number | null;
  unit_title: string | null;
  body: string;
  updated_at: string;
};

export async function listTextbookPages(textbookId: string): Promise<TextbookPageRow[]> {
  const rows = await (
    await getDb()
  ).list<TextbookPageRow>("textbook_pages", { textbook_id: textbookId });
  return rows.sort((a, b) => a.page_no - b.page_no);
}

export type TemplateOption = { id: string; area: Area; name: string; question_count: number };

/** 시험 양식. 받은 기준표의 순서다. */
export async function listTemplates(): Promise<TemplateOption[]> {
  const rows = await (await getDb()).list<TemplateOption & { sort_no: number }>("exam_templates");
  return rows
    .sort((a, b) => a.sort_no - b.sort_no || byName(a, b))
    .map(({ id, area, name, question_count }) => ({ id, area, name, question_count }));
}

/** 반 기본 교재와 성적표의 교재 칸에서 고를 이름. 목록에 없는 이름도 직접 적을 수 있다. */
export async function listBookNames(): Promise<BookNames> {
  const books = await listTextbooks();
  const names = (areas: readonly Area[]) => [
    ...new Set(books.filter((book) => areas.includes(book.area)).map((book) => book.name)),
  ];
  return {
    vocab_book: names(BOOK_FIELD_AREAS.vocab_book),
    wg_book: names(BOOK_FIELD_AREAS.wg_book),
    rl_book: names(BOOK_FIELD_AREAS.rl_book),
  };
}
