import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";

// 교재 이름과 글은 모두 지어낸 것이다.
const visit = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });
const pageText = (page: Page) => page.getByLabel(/^\d+쪽 본문$/);

const KITE =
  "Unit 1 The Green Kite\nSora has a green kite. She runs up the hill with her brother. The kite dances in the wind and never falls down.";
const SCAN = "The baker makes seven round cakes. A gray cat sleeps under the table.";

/** 글이 그림으로만 들어 있는 쪽을 만든다. */
async function picture(page: Page, text: string) {
  await page.setViewportSize({ width: 900, height: 1200 });
  await page.setContent(
    `<body style="margin:80px;font:34px/1.8 Georgia;background:#fff;color:#000">${text}</body>`,
  );
  const image = await page.screenshot();
  await page.setViewportSize({ width: 1280, height: 900 });
  return image;
}
async function makePdf(pages: (string | Buffer)[]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const content of pages) {
    const sheet = pdf.addPage([450, 600]);
    if (typeof content === "string")
      sheet.drawText(content, { x: 30, y: 540, size: 12, font, maxWidth: 380, lineHeight: 18 });
    else sheet.drawImage(await pdf.embedPng(content), { x: 0, y: 0, width: 450, height: 600 });
  }
  return Buffer.from(await pdf.save());
}

test("PDF로 교재를 추가하면 그림 속 글자까지 읽고, 고치고, 사진으로 더하고, 삭제한다", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http") && url.hostname !== "localhost") outside.push(url.host);
  });
  const scan = await picture(page, SCAN);
  const buffer = await makePdf([KITE, scan, KITE.replace("Unit 1 The Green Kite", "Unit 2 Rain")]);

  await visit(page, "/textbooks");
  await page.getByRole("link", { name: "Reading 교재 추가" }).click();
  const add = page.getByRole("button", { name: "교재 추가하기" });
  const file = page.getByLabel("교재 파일 (없으면 비워 두세요)");
  await file.setInputFiles({ name: "가상.hwp", mimeType: "", buffer: Buffer.from("x") });
  await expect(page.getByText("PDF로 저장해서 올려 주세요.").last()).toBeVisible();
  await expect(add).toBeDisabled();
  await page.getByLabel("교재 이름").fill("");
  await file.setInputFiles({
    name: "알파리딩_9Z_교사용_20260101.pdf",
    mimeType: "application/pdf",
    buffer,
  });
  await expect(page.getByText("다 읽었습니다. 3쪽 · Unit 1~2.")).toBeVisible({ timeout: 40_000 });
  await expect(page.getByLabel("교재 이름")).toHaveValue("알파리딩 9Z");
  await expect(page.getByText("시험 양식")).toHaveCount(0);
  await add.click();
  await expect(page.getByRole("heading", { level: 1, name: "알파리딩 9Z" })).toBeVisible();
  const detail = page.url();

  // 원본은 그대로 열린다.
  const link = page.getByRole("link", { name: "원본 PDF 열기" });
  const original = await page.request.get((await link.getAttribute("href"))!);
  expect(Buffer.compare(await original.body(), buffer)).toBe(0);

  await expect(pageText(page)).toHaveValue(/Sora has a green kite/);
  await page.getByRole("button", { name: "다음 쪽" }).click();
  await expect(page.getByLabel("2쪽 본문")).toHaveValue(/baker makes seven round cakes/);
  await page.getByLabel("2쪽 본문").fill("The baker makes eight round cakes.");
  await page.getByLabel("Unit 번호").fill("둘");
  const body = page.getByRole("region", { name: "본문" });
  await body.getByRole("button", { name: "저장하기" }).click();
  await expect(page.getByText("1부터 999까지의 숫자로")).toBeVisible();
  await page.getByLabel("Unit 번호").fill("2");
  await body.getByRole("button", { name: /저장/ }).click();
  await expect(page.getByLabel("볼 쪽").locator("option:checked")).toHaveText(/^2쪽 · Unit 2/);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByLabel("2쪽 본문")).toHaveValue("The baker makes eight round cakes.");

  await page.getByRole("button", { name: "사진 · 붙여넣기로 더하기" }).click();
  await page
    .getByLabel("교재 사진 (붙여넣기만 할 때는 비워 두세요)")
    .setInputFiles({ name: "쪽.png", mimeType: "image/png", buffer: scan });
  const typed = page.getByLabel("본문", { exact: true }).and(page.locator("textarea"));
  await expect(typed).toHaveValue(/gray cat\s+sleeps under the table/, { timeout: 40_000 });
  await typed.fill(`Unit 3 The Baker\n${await typed.inputValue()}\nUnit 4 Snow\nIt is cold.`);
  await page.getByRole("button", { name: "본문에 더하기" }).click();
  await expect(page.getByText("본문 뒤에 2쪽을 더했습니다.")).toBeVisible();
  await expect(page.getByText("5쪽 · Unit 1~4")).toBeVisible();

  await page.getByRole("button", { name: "교재 삭제" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("본문 5쪽, 올린 원본 파일이 함께 삭제됩니다.");
  await dialog.getByRole("button", { name: "삭제하기" }).click();
  await expect(page).toHaveURL(/\/textbooks\?area=reading$/);
  await expect(page.getByRole("link", { name: "알파리딩 9Z" })).toHaveCount(0);
  expect((await page.request.get(`${detail}/file`)).status()).toBe(404);
  // 글자를 읽으면서 밖으로 보낸 것이 없다.
  expect(outside).toEqual([]);
});

test("여러 PDF를 한 권씩 읽어 올리고, 실패한 파일만 다시 시도한다", async ({ page }) => {
  test.setTimeout(60_000);
  await visit(page, "/textbooks");
  await page.getByRole("link", { name: "여러 교재 올리기" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Reading 여러 교재 올리기" }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");
  const pdf = (name: string, buffer: Buffer) => ({ name, mimeType: "application/pdf", buffer });
  const good = await makePdf([KITE, KITE.replace("Unit 1 The Green Kite", "Unit 2 Rain")]);
  await page
    .getByLabel("교재 PDF")
    .setInputFiles([
      pdf("묶음 읽기 2_교사용.pdf", good),
      pdf("묶음 읽기 3.pdf", Buffer.from("PDF가 아닌 글")),
      pdf("가상 읽기 1.pdf", good),
      { name: "메모.txt", mimeType: "text/plain", buffer: Buffer.from("x") },
    ]);
  await expect(page.getByText("PDF가 아닌 파일 1개는 뺐습니다")).toBeVisible();
  const list = page.getByRole("region", { name: "올릴 교재" });
  await expect(list.getByRole("listitem")).toHaveCount(3);
  // 이미 있는 이름은 고치기 전에는 올릴 수 없다.
  const start = list.getByRole("button", { name: "3권 올리기" });
  await expect(list).toContainText("같은 이름의 교재가 이미 있습니다");
  await expect(start).toBeDisabled();
  await page.getByLabel("가상 읽기 1.pdf의 교재 이름").fill("묶음 읽기 1");
  await start.click();
  await expect(list.getByRole("status")).toHaveText("3권 중 2권 완료 · 오류 1권");
  await expect(list.getByRole("listitem").filter({ hasText: "완료" })).toHaveCount(2);
  await expect(list).toContainText("2쪽 · Unit 1~2");
  await list.getByRole("button", { name: "실패한 1권 다시 시도하기" }).click();
  await expect(list.getByRole("status")).toHaveText("3권 중 2권 완료 · 오류 1권");
  await list.getByRole("button", { name: "묶음 읽기 3 빼기" }).click();
  await expect(list.getByRole("status")).toHaveText("2권 중 2권 완료");
  await list.getByRole("link", { name: "묶음 읽기 2" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "묶음 읽기 2" })).toBeVisible();
});

test("Unit 밖의 쪽은 접어 두고, Unit 번호를 적으면 본문으로 옮긴다", async ({ page }) => {
  await visit(page, "/textbooks");
  await page.getByRole("link", { name: "가상 읽기 1" }).click();
  await expect(page.getByLabel("1쪽 본문")).toBeVisible();
  const picker = page.getByLabel("볼 쪽", { exact: true });
  await expect(picker.locator("option")).toHaveCount(3);
  const outside = page.getByLabel("Unit 밖에서 볼 쪽");
  await expect(outside).toBeHidden();
  await page.getByText("Unit 밖의 쪽 1쪽 보기").click();
  await outside.selectOption("4");
  await expect(page.getByLabel("4쪽 본문")).toHaveValue(/^Answer Key/);
  await expect(page.getByLabel("1쪽 본문")).toHaveCount(0);
});

test("이름만 등록한 교재를 반과 성적표의 교재 칸에서 고를 수 있다", async ({ page }) => {
  await visit(page, "/textbooks?area=vocabulary");
  await page.getByRole("link", { name: "Vocabulary 교재 추가" }).click();
  await expect(page.getByLabel(/교재 파일/)).toHaveCount(0);
  await page.getByLabel("교재 이름").fill("가상단어 1");
  await page.getByRole("button", { name: "교재 추가하기" }).click();
  await expect(page.getByText("같은 이름의 교재가 이미 있습니다")).toBeVisible();
  await page.getByLabel("교재 이름").fill("가상 단어 새것");
  await page.getByRole("button", { name: "교재 추가하기" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "가상 단어 새것" })).toBeVisible();

  await visit(page, "/classes/new");
  const options = page.locator('datalist[id="books-vocab_book"] option[value="가상 단어 새것"]');
  await expect(options).toHaveCount(1);
  await expect(page.getByLabel("Vocabulary 교재")).toHaveAttribute("list", "books-vocab_book");

  // 영역을 바꾸면 그 영역의 목록으로 옮겨 간다.
  await visit(page, "/textbooks?area=vocabulary");
  await page.getByRole("link", { name: "가상 단어 새것" }).click();
  await page.getByRole("combobox", { name: "영역" }).selectOption("listening");
  await page.getByRole("button", { name: "저장하기" }).click();
  await expect(page.getByText("모두 저장됨")).toBeVisible();
  await visit(page, "/textbooks?area=listening");
  await expect(page.getByRole("link", { name: "가상 단어 새것" })).toBeVisible();
});

test("데스크실장은 교재를 보기만 한다", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "preview_role", value: "desk", url: baseURL! }]);
  await visit(page, "/textbooks");
  await expect(page.getByRole("link", { name: "Reading 교재 추가" })).toHaveCount(0);
  await page.getByRole("link", { name: "가상 읽기 1" }).click();
  await expect(page.getByLabel("1쪽 본문")).toBeDisabled();
  await expect(page.getByRole("button", { name: /저장|삭제|바꾸기|더하기/ })).toHaveCount(0);
});
