import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

// 시험지 글은 모두 지어낸 것이다.
const visit = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });
const QUESTION = "1. What does the owl carry?";
const NARROW = "Page 2 starts at the very top.";

async function makePaper() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.addPage([595.28, 841.89]).drawText(QUESTION, { x: 60, y: 640, size: 12, font });
  pdf.addPage([595.28, 841.89]).drawText(NARROW, { x: 60, y: 815, size: 12, font });
  return Buffer.from(await pdf.save());
}
async function readTexts(path: string) {
  const pdf = await getDocument({ data: new Uint8Array(await readFile(path)), verbosity: 0 })
    .promise;
  const texts: string[] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const { items } = await (await pdf.getPage(number)).getTextContent();
    texts.push(items.map((item) => ("str" in item ? item.str : "")).join("|"));
  }
  return texts;
}

test("공식 시험지를 올려 머리글을 얹고, 고치고, 복제하고, 삭제한다", async ({ page }) => {
  test.setTimeout(90_000);
  await visit(page, "/exam-papers");
  await expect(page).toHaveURL(/\/exam-papers\/writing/);
  await page.getByRole("link", { name: "Reading · Grammar" }).click();
  await expect(page.getByRole("combobox", { name: "분기" })).toHaveCount(0);
  const books = page.getByRole("navigation", { name: "교재" });
  await expect(books.getByRole("link")).toHaveText([
    "가상 읽기 10",
    "가상 읽기 20",
    "가상 문법 10",
  ]);
  await books.getByRole("link", { name: "가상 읽기 2" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "가상 읽기 2" })).toBeVisible();
  await expect(page.getByText("이 교재의 시험지가 아직 없습니다.")).toBeVisible();
  await page.getByRole("link", { name: "시험지 올리기" }).click();

  const file = page.getByLabel("공식 시험지 PDF");
  const submit = page.getByRole("button", { name: "올리고 미리보기" });
  await file.setInputFiles({
    name: "시험.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("x"),
  });
  await expect(page.getByText("PDF를 열지 못했습니다.")).toBeVisible();
  await expect(submit).toBeDisabled();
  await page.getByLabel("이름 (없으면 비워 두세요)").fill("");
  await file.setInputFiles({
    name: "가상읽기2_Unit 1-6_Midterm.pdf",
    mimeType: "application/pdf",
    buffer: await makePaper(),
  });
  await expect(page.getByText("2쪽을 확인했습니다. 위 여백이 좁은 쪽이 1쪽 있어")).toBeVisible();
  const shrink = page.getByLabel("시험지를 조금 줄여서 머리글 자리 만들기");
  await expect(shrink).toBeChecked();
  await expect(page.getByLabel("처음")).toHaveValue("1");
  await expect(page.getByLabel(/^끝/)).toHaveValue("6");
  await expect(page.getByLabel("이름 (없으면 비워 두세요)")).toHaveValue("Midterm");
  await submit.click();

  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText("Unit 1~6 · Midterm");
  await expect(page.getByText("2쪽 모두 머리글이 시험지 글자와 겹치지 않습니다.")).toBeVisible();
  await expect(page.getByRole("group", { name: /^시험지 \d쪽$/ })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "인쇄하기" })).toBeEnabled();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "PDF 내려받기" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("가상 읽기 2 Unit 1~6 · Midterm.pdf");
  const [first, second] = await readTexts(await download.path());
  expect(first).toContain(QUESTION);
  expect(first).toContain("이름");
  expect(second).toContain(NARROW);
  expect(second).not.toContain("이름");

  // 줄이기를 끄면 겹치는 쪽을 알려준다.
  const detail = page.url();
  await page.getByRole("button", { name: "수정" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("처음").fill("7");
  await dialog.getByRole("button", { name: "저장하기" }).click();
  await expect(dialog.getByText("끝 번호는 처음 번호와 같거나 커야 합니다.")).toBeVisible();
  await dialog.getByLabel(/^끝/).fill("");
  await dialog.getByLabel("시험지를 조금 줄여서 머리글 자리 만들기").uncheck();
  await dialog.getByRole("button", { name: "저장하기" }).click();
  await expect(title).toHaveText("Unit 7 · Midterm");
  await expect(page.getByText("겹치는 쪽이 있습니다: 2쪽.")).toBeVisible();

  await page.getByRole("button", { name: "복제" }).click();
  await expect(title).toHaveText("Unit 7 · Midterm (복사본)");
  await visit(page, detail);
  await page.getByRole("button", { name: "삭제" }).click();
  await dialog.getByRole("button", { name: "삭제하기" }).click();
  await expect(page).toHaveURL(/\/exam-papers\/library\?book=/);

  // 복제한 시험지는 원본을 함께 쓰므로 그대로 열린다.
  const table = page.getByRole("table");
  await expect(table.getByRole("link")).toHaveText(["Unit 7 · Midterm (복사본)"]);
  await table.getByRole("link").click();
  await expect(page.getByRole("group", { name: "시험지 1쪽" })).toBeVisible();
  const copy = page.url();

  await visit(page, "/textbooks");
  await expect(page.getByRole("row", { name: /가상 읽기 2/ })).toContainText("1개");
  await page.getByRole("link", { name: "가상 읽기 2" }).click();
  await page.getByRole("button", { name: "교재 삭제" }).click();
  await expect(dialog).toContainText("저장된 시험지 1개가 함께 삭제됩니다.");
  await dialog.getByRole("button", { name: "취소" }).click();
  await visit(page, copy);
  await page.getByRole("button", { name: "삭제" }).click();
  await dialog.getByRole("button", { name: "삭제하기" }).click();
  await expect(page.getByText("이 교재의 시험지가 아직 없습니다.")).toBeVisible();
  expect((await page.request.get(`${copy}/file`)).status()).toBe(404);
});

test("데스크실장은 시험지를 보기만 한다", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "preview_role", value: "desk", url: baseURL! }]);
  await visit(page, "/exam-papers/library");
  await expect(page.getByText("보기만 할 수 있는 화면입니다.")).toBeVisible();
  await expect(page.getByRole("link", { name: "시험지 올리기" })).toHaveCount(0);
});
