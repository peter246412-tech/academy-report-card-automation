"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toResult, type ActionResult } from "@/lib/action-result";
import { getDb } from "@/lib/db";
import { createUploadUrl, removeFile } from "@/lib/storage";
import { AREAS } from "@/lib/textbooks/areas";
import { cleanText, id, optionalId, requiredText } from "@/lib/validation";

const refresh = () => revalidatePath("/", "layout");

/** 줄바꿈은 남기고, DB에 넣을 수 없는 글자를 뺀다. */
const bodyText = z.string().transform((value) =>
  value
    .toWellFormed()
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ""),
);
const UNIT_MESSAGE = "Unit 번호는 1부터 999까지의 숫자로 적어 주세요.";
const unitNo = z.int(UNIT_MESSAGE).min(1, UNIT_MESSAGE).max(999, UNIT_MESSAGE);

const pagesSchema = z
  .array(
    z.object({
      unit_no: unitNo.nullable(),
      unit_title: z.string().max(200).nullable(),
      text: bodyText,
    }),
  )
  .min(1, "넣을 글이 없습니다.")
  .max(1500, "한 번에 1500쪽까지 넣을 수 있습니다.")
  .refine((pages) => pages.some((page) => page.text.trim()), {
    message: "글자를 찾지 못했습니다. 파일을 확인하거나 글을 붙여넣어 주세요.",
  });
/** 보관함에 먼저 올린 PDF. 경로는 startUpload가 만든 것이다. */
const fileSchema = z
  .object({
    path: z.string().regex(/^[0-9a-f-]{36}\.pdf$/),
    name: z.string().transform(cleanText).pipe(z.string().min(1).max(255)),
  })
  .nullable();
export type UploadedFile = z.input<typeof fileSchema>;

const bookSchema = z.object({
  area: z.enum(AREAS),
  name: requiredText("교재 이름을 적어 주세요."),
  templateId: optionalId,
});

/** PDF를 올릴 주소. 브라우저가 이 주소로 파일을 바로 보낸다. */
export async function startUpload(): Promise<ActionResult<{ path: string; url: string }>> {
  return toResult("papers", async () => {
    const path = `${crypto.randomUUID()}.pdf`;
    return { path, url: await createUploadUrl(path) };
  });
}

const createSchema = bookSchema.extend({ pages: pagesSchema.nullable(), file: fileSchema });

export async function createTextbook(
  input: z.input<typeof createSchema>,
): Promise<ActionResult<string>> {
  return toResult("papers", async () => {
    const book = createSchema.parse(input);
    const db = await getDb();
    let created: string | null = null;
    try {
      created = await db.call<string>("save_textbook", {
        p_id: null,
        p_area: book.area,
        p_name: book.name,
        p_template_id: book.templateId,
        p_expected_updated_at: null,
      });
      if (book.pages) await callSaveBody(created, book.pages, book.file, false);
    } catch (error) {
      // 이름만 남은 교재가 생기지 않게 되돌린다.
      if (created) await db.call("delete_textbook", { p_id: created });
      await removeFile(book.file?.path ?? null);
      throw error;
    }
    refresh();
    return created;
  });
}

const updateSchema = bookSchema.extend({ id, updatedAt: z.string() });

export async function updateTextbook(input: z.input<typeof updateSchema>): Promise<ActionResult> {
  return toResult("papers", async () => {
    const book = updateSchema.parse(input);
    await (
      await getDb()
    ).call("save_textbook", {
      p_id: book.id,
      p_area: book.area,
      p_name: book.name,
      p_template_id: book.templateId,
      p_expected_updated_at: book.updatedAt,
    });
    refresh();
  });
}

const bodySchema = z.object({ id, pages: pagesSchema, file: fileSchema, append: z.boolean() });

/** 본문을 통째로 바꾸거나 뒤에 더한다. 돌려주는 값은 넣은 쪽수다. */
export async function saveTextbookBody(
  input: z.input<typeof bodySchema>,
): Promise<ActionResult<number>> {
  return toResult("papers", async () => {
    const body = bodySchema.parse(input);
    try {
      await removeFile(await callSaveBody(body.id, body.pages, body.file, body.append));
    } catch (error) {
      await removeFile(body.file?.path ?? null);
      throw error;
    }
    refresh();
    return body.pages.length;
  });
}

/** 바꾸기 전의 원본 경로를 돌려준다. */
async function callSaveBody(
  textbookId: string,
  pages: z.output<typeof pagesSchema>,
  file: z.output<typeof fileSchema>,
  append: boolean,
): Promise<string | null> {
  return (await getDb()).call<string | null>("save_textbook_body", {
    p_id: textbookId,
    p_pages: pages,
    p_append: append,
    p_file_path: file?.path ?? null,
    p_file_name: file?.name ?? null,
  });
}

const pageSchema = z.object({
  id,
  /** 빈칸이면 Unit에 넣지 않는다. */
  unitNo: z
    .string()
    .transform((value) => (value.trim() ? Number(value) : null))
    .pipe(unitNo.nullable()),
  body: bodyText,
  updatedAt: z.string(),
});

export async function saveTextbookPage(input: z.input<typeof pageSchema>): Promise<ActionResult> {
  return toResult("papers", async () => {
    const page = pageSchema.parse(input);
    await (
      await getDb()
    ).call("save_textbook_page", {
      p_id: page.id,
      p_body: page.body,
      p_unit_no: page.unitNo,
      p_expected_updated_at: page.updatedAt,
    });
    refresh();
  });
}

export async function deleteTextbook(textbookId: string): Promise<ActionResult> {
  return toResult("papers", async () => {
    const path = await (
      await getDb()
    ).call<string | null>("delete_textbook", { p_id: id.parse(textbookId) });
    await removeFile(path);
    refresh();
  });
}
